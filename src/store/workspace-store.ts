import { createStore } from '@tanstack/store'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import {
  type ResumeDocument,
  type ResumeSnapshot,
  type WorkspaceStoreData,
  workspaceStoreSchema,
} from '@/domain/resume-schema'

import {
  type StorageAdapter,
  WORKSPACE_STORAGE_KEY,
  createBrowserLocalStorageAdapter,
} from './storage'

export type SaveStatusKind = 'idle' | 'saving' | 'saved' | 'degraded'

export interface SaveStatus {
  kind: SaveStatusKind
  message: string
  updatedAt?: string
}

export interface WorkspaceRuntimeState {
  workspace: WorkspaceStoreData
  revision: number
  saveStatus: SaveStatus
  textUndoStack: ResumeDocument[]
}

export interface WorkspaceControllerOptions {
  storage?: StorageAdapter
  debounceMs?: number
  now?: () => string
}

const MAX_TEXT_UNDO_DEPTH = 50

function getActiveSnapshot(workspace: WorkspaceStoreData): ResumeSnapshot {
  if (workspace.activeSlot !== null) {
    const slotSnapshot = workspace.slots[workspace.activeSlot]
    if (slotSnapshot) return slotSnapshot
  }
  return workspace.draft
}

function updateActiveDocument(
  workspace: WorkspaceStoreData,
  updater: (doc: ResumeDocument) => ResumeDocument,
  updatedAt: string,
): WorkspaceStoreData {
  const active = getActiveSnapshot(workspace)
  const nextSnapshot: ResumeSnapshot = {
    ...active,
    document: updater(active.document),
    updatedAt,
  }

  if (workspace.activeSlot !== null) {
    const nextSlots: WorkspaceStoreData['slots'] = [
      workspace.slots[0],
      workspace.slots[1],
      workspace.slots[2],
    ]
    nextSlots[workspace.activeSlot] = nextSnapshot
    return {
      ...workspace,
      slots: nextSlots,
    }
  }

  return {
    ...workspace,
    draft: nextSnapshot,
  }
}

function loadInitialWorkspace(
  storage: StorageAdapter,
  now: () => string,
): { workspace: WorkspaceStoreData; saveStatus: SaveStatus } {
  try {
    const raw = storage.getItem(WORKSPACE_STORAGE_KEY)
    if (!raw) {
      return {
        workspace: createDefaultWorkspaceData(now()),
        saveStatus: { kind: 'idle', message: '已就绪 · 自动保存已开启' },
      }
    }
    const parsedJson: unknown = JSON.parse(raw)
    const result = workspaceStoreSchema.safeParse(parsedJson)
    if (result.success) {
      return {
        workspace: result.data,
        saveStatus: {
          kind: 'saved',
          message: '已从本机恢复草稿',
          updatedAt: getActiveSnapshot(result.data).updatedAt,
        },
      }
    }
    return {
      workspace: createDefaultWorkspaceData(now()),
      saveStatus: {
        kind: 'degraded',
        message: '本地缓存数据格式异常，已加载默认模板',
      },
    }
  } catch {
    return {
      workspace: createDefaultWorkspaceData(now()),
      saveStatus: {
        kind: 'degraded',
        message: '无法读取浏览器本地存储，当前仅在会话内编辑',
      },
    }
  }
}

export function createWorkspaceController(options: WorkspaceControllerOptions = {}) {
  const storage = options.storage ?? createBrowserLocalStorageAdapter()
  const debounceMs = options.debounceMs ?? 350
  const now = options.now ?? (() => new Date().toISOString())

  const initial = loadInitialWorkspace(storage, now)

  const store = createStore<WorkspaceRuntimeState>({
    workspace: initial.workspace,
    revision: 1,
    saveStatus: initial.saveStatus,
    textUndoStack: [],
  })

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let hasPendingSave = false

  const persistNow = () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    hasPendingSave = false

    const { workspace } = store.state
    try {
      const serialized = JSON.stringify(workspace)
      storage.setItem(WORKSPACE_STORAGE_KEY, serialized)
      const updatedAt = getActiveSnapshot(workspace).updatedAt
      store.setState((prev) => ({
        ...prev,
        saveStatus: {
          kind: 'saved',
          message: '已自动保存到本机',
          updatedAt,
        },
      }))
    } catch {
      store.setState((prev) => ({
        ...prev,
        saveStatus: {
          kind: 'degraded',
          message: '浏览器存储空间不足或不可用，更改暂未写入本机，请及时导出备份',
        },
      }))
    }
  }

  const scheduleSave = () => {
    hasPendingSave = true
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
    }
    saveTimer = setTimeout(() => {
      persistNow()
    }, debounceMs)
  }

  const mutateDocument = (
    updater: (doc: ResumeDocument) => ResumeDocument,
    options?: { recordTextUndo?: boolean },
  ) => {
    const recordTextUndo = options?.recordTextUndo ?? true
    const timestamp = now()
    store.setState((prev) => {
      const prevDoc = getActiveSnapshot(prev.workspace).document
      const nextStack = recordTextUndo
        ? [...prev.textUndoStack, prevDoc].slice(-MAX_TEXT_UNDO_DEPTH)
        : prev.textUndoStack
      return {
        ...prev,
        workspace: updateActiveDocument(prev.workspace, updater, timestamp),
        textUndoStack: nextStack,
        saveStatus: {
          kind: 'saving',
          message: '保存中...',
          updatedAt: timestamp,
        },
      }
    })
    scheduleSave()
  }

  const undoText = (): boolean => {
    const { textUndoStack } = store.state
    if (textUndoStack.length === 0) return false

    const previousDoc = textUndoStack[textUndoStack.length - 1]!
    const timestamp = now()
    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => previousDoc, timestamp),
      revision: prev.revision + 1,
      textUndoStack: prev.textUndoStack.slice(0, -1),
      saveStatus: {
        kind: 'saving',
        message: '保存中...',
        updatedAt: timestamp,
      },
    }))
    scheduleSave()
    return true
  }

  const flush = () => {
    if (!hasPendingSave && saveTimer === null) return
    persistNow()
  }

  const dispose = () => {
    flush()
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
  }

  return {
    store,
    getActiveSnapshot: () => getActiveSnapshot(store.state.workspace),
    mutateDocument,
    undoText,
    flush,
    dispose,
  }
}

export type WorkspaceController = ReturnType<typeof createWorkspaceController>
export { getActiveSnapshot }
