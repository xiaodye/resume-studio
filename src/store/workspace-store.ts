import { createStore } from '@tanstack/store'

import { createDefaultResumeDocument, createDefaultWorkspaceData } from '@/domain/default-template'
import {
  type BulletHost,
  type ExperienceSectionKey,
  type ProjectRef,
  findExperienceEntry,
  getBulletsForHost,
  hasBulletHost,
  insertBullet,
  insertEducationEntry,
  insertInternshipEntry,
  insertPersonalEntry,
  insertSubProject,
  removeBullet,
  removeEducationEntry,
  removeInternshipEntry,
  removePersonalEntry,
  removeSubProject,
  setExperienceLogo as applyExperienceLogoMutation,
  setPortraitPhoto as applyPortraitPhotoMutation,
} from '@/domain/document-mutations'
import {
  createNewBullet,
  createNewEducationEntry,
  createNewInternshipEntry,
  createNewPersonalProjectEntry,
  createNewSubProject,
} from '@/domain/entry-factories'
import {
  type BulletItem,
  type EducationEntry,
  type InternshipEntry,
  type LayoutSettings,
  type LogoAsset,
  type PersonalProjectEntry,
  type ResumeDocument,
  type ResumeSnapshot,
  type SubProject,
  type WorkspaceStoreData,
  layoutSettingsSchema,
  workspaceStoreSchema,
} from '@/domain/resume-schema'

import { focusTargetId } from './focus-target'
import {
  type StorageAdapter,
  WORKSPACE_STORAGE_KEY,
  createBrowserLocalStorageAdapter,
} from './storage'
import {
  type SelectedBulletRef,
  type SelectedExperienceRef,
  type WorkspaceSelection,
  applyExperienceSelection,
  createInitialSelection,
  reconcileSelection,
} from './workspace-selection'

export type SaveStatusKind = 'idle' | 'saving' | 'saved' | 'degraded'

export interface SaveStatus {
  kind: SaveStatusKind
  message: string
  updatedAt?: string
}

export interface DeletedEducationItem {
  entry: EducationEntry
  index: number
}

export type DeletedExperienceItem =
  | { kind: 'internship'; entry: InternshipEntry; index: number }
  | { kind: 'personal'; entry: PersonalProjectEntry; index: number }
  | {
      kind: 'subproject'
      section: ExperienceSectionKey
      entryId: string
      project: SubProject
      index: number
    }

export interface DeletedBulletItem {
  host: BulletHost
  bullet: BulletItem
  index: number
}

export interface PendingFocusRequest {
  focusId: string
  nonce: number
}

export interface WorkspaceRuntimeState {
  workspace: WorkspaceStoreData
  revision: number
  saveStatus: SaveStatus
  textUndoStack: ResumeDocument[]
  selection: WorkspaceSelection
  educationUndoStack: DeletedEducationItem[]
  experienceUndoStack: DeletedExperienceItem[]
  bulletUndoStack: DeletedBulletItem[]
  pendingFocus: PendingFocusRequest | null
}

export interface WorkspaceControllerOptions {
  storage?: StorageAdapter
  debounceMs?: number
  now?: () => string
}

export interface BulletUndoStatus {
  canRestore: boolean
  blockedByDeletedProject: boolean
}

const MAX_TEXT_UNDO_DEPTH = 50

function makeSavingStatus(updatedAt: string): SaveStatus {
  return { kind: 'saving', message: '保存中...', updatedAt }
}

function getActiveSnapshot(workspace: WorkspaceStoreData): ResumeSnapshot {
  return workspace.draft
}

export function getBulletUndoStatus(state: WorkspaceRuntimeState): BulletUndoStatus {
  const top = state.bulletUndoStack[state.bulletUndoStack.length - 1]
  if (!top) {
    return { canRestore: false, blockedByDeletedProject: false }
  }
  const doc = getActiveSnapshot(state.workspace).document
  const hostExists = hasBulletHost(doc, top.host)
  return {
    canRestore: hostExists,
    blockedByDeletedProject: !hostExists,
  }
}

export function canRestoreTopExperience(state: WorkspaceRuntimeState): boolean {
  const top = state.experienceUndoStack[state.experienceUndoStack.length - 1]
  if (!top) return false
  if (top.kind !== 'subproject') return true
  const doc = getActiveSnapshot(state.workspace).document
  return findExperienceEntry(doc, top.section, top.entryId) !== null
}

function updateActiveSnapshot(
  workspace: WorkspaceStoreData,
  updater: (snapshot: ResumeSnapshot) => ResumeSnapshot,
): WorkspaceStoreData {
  return { ...workspace, draft: updater(workspace.draft) }
}

function updateActiveDocument(
  workspace: WorkspaceStoreData,
  updater: (doc: ResumeDocument) => ResumeDocument,
  updatedAt: string,
): WorkspaceStoreData {
  return updateActiveSnapshot(workspace, (active) => ({
    ...active,
    document: updater(active.document),
    updatedAt,
  }))
}

function updateActiveSettings(
  workspace: WorkspaceStoreData,
  updater: (settings: LayoutSettings) => LayoutSettings,
  updatedAt: string,
): WorkspaceStoreData {
  return updateActiveSnapshot(workspace, (active) => ({
    ...active,
    settings: updater(active.settings),
    updatedAt,
  }))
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
  const initialDoc = getActiveSnapshot(initial.workspace).document

  const store = createStore<WorkspaceRuntimeState>({
    workspace: initial.workspace,
    revision: 1,
    saveStatus: initial.saveStatus,
    textUndoStack: [],
    selection: createInitialSelection(initialDoc),
    educationUndoStack: [],
    experienceUndoStack: [],
    bulletUndoStack: [],
    pendingFocus: null,
  })

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let hasPendingSave = false
  let focusNonce = 0

  const nextFocus = (focusId: string): PendingFocusRequest => {
    focusNonce += 1
    return { focusId, nonce: focusNonce }
  }

  const persistNow = (): boolean => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    hasPendingSave = false

    const { workspace } = store.state
    try {
      storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace))
      const updatedAt = getActiveSnapshot(workspace).updatedAt
      store.setState((prev) => ({
        ...prev,
        saveStatus: { kind: 'saved', message: '已自动保存到本机', updatedAt },
      }))
      return true
    } catch {
      store.setState((prev) => ({
        ...prev,
        saveStatus: {
          kind: 'degraded',
          message: '浏览器存储空间不足或不可用，更改暂未写入本机，请及时导出备份',
        },
      }))
      return false
    }
  }

  const scheduleSave = () => {
    hasPendingSave = true
    if (saveTimer !== null) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => persistNow(), debounceMs)
  }

  const commitDocumentState = (
    updater: (prev: WorkspaceRuntimeState, timestamp: string) => WorkspaceRuntimeState,
  ) => {
    const timestamp = now()
    store.setState((prev) => updater(prev, timestamp))
    scheduleSave()
  }

  const mutateDocument = (
    updater: (doc: ResumeDocument) => ResumeDocument,
    mutationOptions?: { recordTextUndo?: boolean },
  ) => {
    const recordTextUndo = mutationOptions?.recordTextUndo ?? true
    commitDocumentState((prev, timestamp) => {
      const prevDoc = getActiveSnapshot(prev.workspace).document
      return {
        ...prev,
        workspace: updateActiveDocument(prev.workspace, updater, timestamp),
        textUndoStack: recordTextUndo
          ? [...prev.textUndoStack, prevDoc].slice(-MAX_TEXT_UNDO_DEPTH)
          : prev.textUndoStack,
        saveStatus: makeSavingStatus(timestamp),
      }
    })
  }

  const undoText = (): boolean => {
    const { textUndoStack } = store.state
    if (textUndoStack.length === 0) return false
    const previousDoc = textUndoStack[textUndoStack.length - 1]!
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => previousDoc, timestamp),
      revision: prev.revision + 1,
      textUndoStack: prev.textUndoStack.slice(0, -1),
      selection: reconcileSelection(previousDoc, prev.selection),
      saveStatus: makeSavingStatus(timestamp),
    }))
    return true
  }

  // --- Selection actions ---

  const selectEducation = (educationId: string) => {
    store.setState((prev) =>
      prev.selection.educationId === educationId
        ? prev
        : { ...prev, selection: { ...prev.selection, educationId } },
    )
  }

  const selectExperience = (section: ExperienceSectionKey, entryId: string) => {
    const doc = getActiveSnapshot(store.state.workspace).document
    const entry = findExperienceEntry(doc, section, entryId)
    if (!entry) return

    store.setState((prev) => ({
      ...prev,
      selection: applyExperienceSelection(
        prev.selection,
        section,
        entryId,
        entry.projects[0]?.id ?? null,
      ),
    }))
  }

  const selectProject = (ref: ProjectRef) => {
    store.setState((prev) => {
      const sameProject =
        prev.selection.activeProject?.section === ref.section &&
        prev.selection.activeProject.entryId === ref.entryId &&
        prev.selection.activeProject.projectId === ref.projectId &&
        prev.selection.bulletHost?.kind === 'project'
      if (sameProject && prev.selection.bullet === null) return prev
      return {
        ...prev,
        selection: {
          ...applyExperienceSelection(prev.selection, ref.section, ref.entryId, ref.projectId),
          bullet:
            prev.selection.bullet &&
            prev.selection.bullet.host.kind === 'project' &&
            prev.selection.bullet.host.projectId === ref.projectId
              ? prev.selection.bullet
              : null,
        },
      }
    })
  }

  const selectSkillsSection = () => {
    store.setState((prev) => ({
      ...prev,
      selection: {
        ...prev.selection,
        activeProject: null,
        bulletHost: { kind: 'skills' },
        bullet: prev.selection.bullet?.host.kind === 'skills' ? prev.selection.bullet : null,
      },
    }))
  }

  const selectBullet = (host: BulletHost, bulletId: string) => {
    store.setState((prev) => {
      if (host.kind === 'skills') {
        return {
          ...prev,
          selection: {
            ...prev.selection,
            activeProject: null,
            bulletHost: host,
            bullet: { host, bulletId },
          },
        }
      }
      return {
        ...prev,
        selection: {
          ...applyExperienceSelection(prev.selection, host.section, host.entryId, host.projectId),
          bullet: { host, bulletId },
        },
      }
    })
  }

  // --- Education CRUD + Undo ---

  const addEducationEntry = () => {
    const newEntry = createNewEducationEntry()
    commitDocumentState((prev, timestamp) => {
      const doc = getActiveSnapshot(prev.workspace).document
      const selectedIdx = doc.sections.education.items.findIndex(
        (item) => item.id === prev.selection.educationId,
      )
      const insertIndex = selectedIdx >= 0 ? selectedIdx : 0
      return {
        ...prev,
        workspace: updateActiveDocument(
          prev.workspace,
          (currentDoc) => insertEducationEntry(currentDoc, newEntry, insertIndex),
          timestamp,
        ),
        selection: { ...prev.selection, educationId: newEntry.id },
        pendingFocus: nextFocus(focusTargetId.educationSchool(newEntry.id)),
        saveStatus: makeSavingStatus(timestamp),
      }
    })
  }

  const deleteSelectedEducation = () => {
    const { selection, workspace } = store.state
    if (!selection.educationId) return
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeEducationEntry(doc, selection.educationId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      educationUndoStack: [...prev.educationUndoStack, removed],
      selection: reconcileSelection(nextDoc, {
        ...prev.selection,
        educationId:
          nextDoc.sections.education.items[
            Math.min(removed.index, Math.max(0, nextDoc.sections.education.items.length - 1))
          ]?.id ?? null,
      }),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const restoreDeletedEducation = () => {
    const { educationUndoStack } = store.state
    if (educationUndoStack.length === 0) return
    const lastDeleted = educationUndoStack[educationUndoStack.length - 1]!

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(
        prev.workspace,
        (doc) => insertEducationEntry(doc, lastDeleted.entry, lastDeleted.index),
        timestamp,
      ),
      revision: prev.revision + 1,
      educationUndoStack: prev.educationUndoStack.slice(0, -1),
      selection: { ...prev.selection, educationId: lastDeleted.entry.id },
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  // --- Experience & Subproject CRUD + Undo ---

  const deletePersonalEntryById = (personalId: string) => {
    const doc = getActiveSnapshot(store.state.workspace).document
    const { nextDoc, removed } = removePersonalEntry(doc, personalId)
    if (!removed) return
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      experienceUndoStack: [
        ...prev.experienceUndoStack,
        { kind: 'personal', entry: removed.entry, index: removed.index },
      ],
      selection: reconcileSelection(nextDoc, prev.selection),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const addInternshipEntry = () => {
    const entry = createNewInternshipEntry()
    const firstProjId = entry.projects[0]?.id ?? null
    commitDocumentState((prev, timestamp) => {
      const doc = getActiveSnapshot(prev.workspace).document
      return {
        ...prev,
        workspace: updateActiveDocument(
          prev.workspace,
          (currentDoc) =>
            insertInternshipEntry(currentDoc, entry, doc.sections.internships.items.length),
          timestamp,
        ),
        selection: applyExperienceSelection(prev.selection, 'internships', entry.id, firstProjId),
        pendingFocus: nextFocus(focusTargetId.internshipCompany(entry.id)),
        saveStatus: makeSavingStatus(timestamp),
      }
    })
  }

  const deleteSelectedInternship = () => {
    const { selection, workspace } = store.state
    if (!selection.internshipId) return
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeInternshipEntry(doc, selection.internshipId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      experienceUndoStack: [
        ...prev.experienceUndoStack,
        { kind: 'internship', entry: removed.entry, index: removed.index },
      ],
      selection: reconcileSelection(nextDoc, prev.selection),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const addPersonalEntry = () => {
    const entry = createNewPersonalProjectEntry()
    const firstProjId = entry.projects[0]?.id ?? null
    commitDocumentState((prev, timestamp) => {
      const doc = getActiveSnapshot(prev.workspace).document
      return {
        ...prev,
        workspace: updateActiveDocument(
          prev.workspace,
          (currentDoc) =>
            insertPersonalEntry(currentDoc, entry, doc.sections.personal.items.length),
          timestamp,
        ),
        selection: applyExperienceSelection(prev.selection, 'personal', entry.id, firstProjId),
        pendingFocus: nextFocus(focusTargetId.personalTitle(entry.id)),
        saveStatus: makeSavingStatus(timestamp),
      }
    })
  }

  const deleteSelectedPersonal = () => {
    const { selection } = store.state
    if (!selection.personalId) return
    deletePersonalEntryById(selection.personalId)
  }

  const addSubProject = () => {
    const { selection, workspace } = store.state
    const targetExp = selection.activeExperience
    if (!targetExp) return

    const doc = getActiveSnapshot(workspace).document
    const entry = findExperienceEntry(doc, targetExp.section, targetExp.entryId)
    if (!entry) return

    const newProject = createNewSubProject()
    const currentIdx =
      selection.activeProject &&
      selection.activeProject.section === targetExp.section &&
      selection.activeProject.entryId === targetExp.entryId
        ? entry.projects.findIndex((p) => p.id === selection.activeProject!.projectId)
        : -1
    const insertIndex = currentIdx >= 0 ? currentIdx + 1 : entry.projects.length

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(
        prev.workspace,
        (currentDoc) =>
          insertSubProject(
            currentDoc,
            targetExp.section,
            targetExp.entryId,
            newProject,
            insertIndex,
          ),
        timestamp,
      ),
      selection: applyExperienceSelection(
        prev.selection,
        targetExp.section,
        targetExp.entryId,
        newProject.id,
      ),
      pendingFocus: nextFocus(focusTargetId.subProjectTitle(newProject.id)),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const deleteSelectedSubProject = () => {
    const { selection, workspace } = store.state
    const targetProj = selection.activeProject
    if (!targetProj) return

    const doc = getActiveSnapshot(workspace).document

    // If a personal project only has a single subproject block, delete the entire personal project entry
    if (targetProj.section === 'personal') {
      const entry = findExperienceEntry(doc, 'personal', targetProj.entryId)
      if (entry && entry.projects.length <= 1) {
        deletePersonalEntryById(entry.id)
        return
      }
    }

    const { nextDoc, removed } = removeSubProject(doc, targetProj)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      experienceUndoStack: [
        ...prev.experienceUndoStack,
        {
          kind: 'subproject',
          section: targetProj.section,
          entryId: targetProj.entryId,
          project: removed.project,
          index: removed.index,
        },
      ],
      selection: reconcileSelection(nextDoc, prev.selection),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const restoreDeletedExperience = (): boolean => {
    if (!canRestoreTopExperience(store.state)) return false
    const { experienceUndoStack, workspace } = store.state
    const top = experienceUndoStack[experienceUndoStack.length - 1]!
    const doc = getActiveSnapshot(workspace).document

    if (top.kind === 'subproject') {
      const nextDoc = insertSubProject(doc, top.section, top.entryId, top.project, top.index)
      commitDocumentState((prev, timestamp) => ({
        ...prev,
        workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
        revision: prev.revision + 1,
        experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
        selection: applyExperienceSelection(
          prev.selection,
          top.section,
          top.entryId,
          top.project.id,
        ),
        saveStatus: makeSavingStatus(timestamp),
      }))
      return true
    }

    const section: ExperienceSectionKey = top.kind === 'internship' ? 'internships' : 'personal'
    const nextDoc =
      top.kind === 'internship'
        ? insertInternshipEntry(doc, top.entry, top.index)
        : insertPersonalEntry(doc, top.entry, top.index)
    const firstProjId = top.entry.projects[0]?.id ?? null

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      revision: prev.revision + 1,
      experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
      selection: applyExperienceSelection(prev.selection, section, top.entry.id, firstProjId),
      saveStatus: makeSavingStatus(timestamp),
    }))
    return true
  }

  // --- Bullet CRUD + Undo (projects & skills) ---

  const addBullet = () => {
    const { selection, workspace } = store.state
    const host = selection.bulletHost
    if (!host) return
    const doc = getActiveSnapshot(workspace).document
    if (!hasBulletHost(doc, host)) return

    const newBullet = createNewBullet(host.kind === 'skills')
    const currentList = getBulletsForHost(doc, host)

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(
        prev.workspace,
        (currentDoc) => insertBullet(currentDoc, host, newBullet, currentList.length),
        timestamp,
      ),
      selection: { ...prev.selection, bullet: { host, bulletId: newBullet.id } },
      pendingFocus: nextFocus(focusTargetId.bullet(newBullet.id)),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const deleteSelectedBullet = () => {
    const { selection, workspace } = store.state
    if (!selection.bullet) return
    const { host, bulletId } = selection.bullet
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeBullet(doc, host, bulletId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      bulletUndoStack: [
        ...prev.bulletUndoStack,
        { host, bullet: removed.bullet, index: removed.index },
      ],
      selection: { ...prev.selection, bullet: null },
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const restoreDeletedBullet = (): boolean => {
    if (!getBulletUndoStatus(store.state).canRestore) return false
    const { bulletUndoStack } = store.state
    const top = bulletUndoStack[bulletUndoStack.length - 1]!

    commitDocumentState((prev, timestamp) => {
      const nextSelection =
        top.host.kind === 'project'
          ? {
              ...applyExperienceSelection(
                prev.selection,
                top.host.section,
                top.host.entryId,
                top.host.projectId,
              ),
              bullet: { host: top.host, bulletId: top.bullet.id },
            }
          : {
              ...prev.selection,
              activeProject: null,
              bulletHost: top.host,
              bullet: { host: top.host, bulletId: top.bullet.id },
            }

      return {
        ...prev,
        workspace: updateActiveDocument(
          prev.workspace,
          (doc) => insertBullet(doc, top.host, top.bullet, top.index),
          timestamp,
        ),
        revision: prev.revision + 1,
        bulletUndoStack: prev.bulletUndoStack.slice(0, -1),
        selection: nextSelection,
        saveStatus: makeSavingStatus(timestamp),
      }
    })
    return true
  }

  // --- Logo & portrait photo actions ---

  const setExperienceLogo = (section: ExperienceSectionKey, entryId: string, logo: LogoAsset) => {
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveDocument(
        prev.workspace,
        (doc) => applyExperienceLogoMutation(doc, section, entryId, logo),
        timestamp,
      ),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const setPortraitPhoto = (photoDataUrl: string | null) => {
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveSnapshot(prev.workspace, (active) => ({
        ...active,
        document: applyPortraitPhotoMutation(active.document, photoDataUrl),
        settings: {
          ...active.settings,
          showPhoto: photoDataUrl !== null,
        },
        updatedAt: timestamp,
      })),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const setShowPhoto = (showPhoto: boolean) => {
    updateLayoutSettings({ showPhoto })
  }

  const updateLayoutSettings = (patch: Partial<LayoutSettings>) => {
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      workspace: updateActiveSettings(
        prev.workspace,
        (current) => layoutSettingsSchema.parse({ ...current, ...patch }),
        timestamp,
      ),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const clearPendingFocus = () => {
    store.setState((prev) => (prev.pendingFocus ? { ...prev, pendingFocus: null } : prev))
  }

  const resetForLoadedWorkspace = (nextWorkspace: WorkspaceStoreData) => {
    const doc = getActiveSnapshot(nextWorkspace).document
    store.setState((prev) => ({
      ...prev,
      workspace: nextWorkspace,
      revision: prev.revision + 1,
      textUndoStack: [],
      educationUndoStack: [],
      experienceUndoStack: [],
      bulletUndoStack: [],
      selection: createInitialSelection(doc),
      pendingFocus: null,
    }))
  }

  const resetToDefaultTemplate = (): boolean => {
    const currentSettings = getActiveSnapshot(store.state.workspace).settings
    const nextWorkspace: WorkspaceStoreData = {
      schemaVersion: 1,
      draft: {
        document: createDefaultResumeDocument(),
        settings: currentSettings,
        updatedAt: now(),
      },
    }
    resetForLoadedWorkspace(nextWorkspace)
    return persistNow()
  }

  const importWorkspace = (nextWorkspace: WorkspaceStoreData): boolean => {
    resetForLoadedWorkspace(nextWorkspace)
    return persistNow()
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
    selectEducation,
    selectExperience,
    selectProject,
    selectSkillsSection,
    selectBullet,
    addEducationEntry,
    deleteSelectedEducation,
    restoreDeletedEducation,
    addInternshipEntry,
    deleteSelectedInternship,
    addPersonalEntry,
    deleteSelectedPersonal,
    addSubProject,
    deleteSelectedSubProject,
    restoreDeletedExperience,
    addBullet,
    deleteSelectedBullet,
    restoreDeletedBullet,
    setExperienceLogo,
    setPortraitPhoto,
    setShowPhoto,
    updateLayoutSettings,
    clearPendingFocus,
    resetForLoadedWorkspace,
    resetToDefaultTemplate,
    importWorkspace,
    flush,
    dispose,
  }
}

export type WorkspaceController = ReturnType<typeof createWorkspaceController>
export type { SelectedBulletRef, SelectedExperienceRef, WorkspaceSelection }
export { getActiveSnapshot }
