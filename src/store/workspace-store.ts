import { createStore } from '@tanstack/store'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import {
  type BulletHost,
  type ExperienceSectionKey,
  findSubProject,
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
  type PersonalProjectEntry,
  type ResumeDocument,
  type ResumeSnapshot,
  type SubProject,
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

export interface SelectedProjectRef {
  section: ExperienceSectionKey
  entryId: string
  projectId: string
}

export interface SelectedExperienceRef {
  section: ExperienceSectionKey
  entryId: string
}

export interface SelectedBulletRef {
  host: BulletHost
  bulletId: string
}

export interface WorkspaceSelection {
  educationId: string | null
  internshipId: string | null
  personalId: string | null
  activeExperience: SelectedExperienceRef | null
  activeProject: SelectedProjectRef | null
  bulletHost: BulletHost | null
  bullet: SelectedBulletRef | null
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
  hasDeleted: boolean
  canRestore: boolean
  blockedByDeletedProject: boolean
}

const MAX_TEXT_UNDO_DEPTH = 50

function getActiveSnapshot(workspace: WorkspaceStoreData): ResumeSnapshot {
  if (workspace.activeSlot !== null) {
    const slotSnapshot = workspace.slots[workspace.activeSlot]
    if (slotSnapshot) return slotSnapshot
  }
  return workspace.draft
}

function createInitialSelection(doc: ResumeDocument): WorkspaceSelection {
  const firstEdu = doc.sections.education.items[0]?.id ?? null
  const firstIntern = doc.sections.internships.items[0] ?? null
  const firstPersonal = doc.sections.personal.items[0] ?? null

  let activeExperience: SelectedExperienceRef | null = null
  let activeProject: SelectedProjectRef | null = null

  if (firstIntern) {
    activeExperience = { section: 'internships', entryId: firstIntern.id }
    const firstProj = firstIntern.projects[0]
    if (firstProj) {
      activeProject = {
        section: 'internships',
        entryId: firstIntern.id,
        projectId: firstProj.id,
      }
    }
  } else if (firstPersonal) {
    activeExperience = { section: 'personal', entryId: firstPersonal.id }
    const firstProj = firstPersonal.projects[0]
    if (firstProj) {
      activeProject = {
        section: 'personal',
        entryId: firstPersonal.id,
        projectId: firstProj.id,
      }
    }
  }

  const bulletHost: BulletHost | null = activeProject
    ? { kind: 'project', ...activeProject }
    : { kind: 'skills' }

  return {
    educationId: firstEdu,
    internshipId: firstIntern?.id ?? null,
    personalId: firstPersonal?.id ?? null,
    activeExperience,
    activeProject,
    bulletHost,
    bullet: null,
  }
}

function reconcileSelection(
  doc: ResumeDocument,
  current: WorkspaceSelection,
): WorkspaceSelection {
  const eduItems = doc.sections.education.items
  const educationId =
    current.educationId && eduItems.some((item) => item.id === current.educationId)
      ? current.educationId
      : (eduItems[0]?.id ?? null)

  const internItems = doc.sections.internships.items
  const internshipId =
    current.internshipId && internItems.some((item) => item.id === current.internshipId)
      ? current.internshipId
      : (internItems[0]?.id ?? null)

  const personalItems = doc.sections.personal.items
  const personalId =
    current.personalId && personalItems.some((item) => item.id === current.personalId)
      ? current.personalId
      : (personalItems[0]?.id ?? null)

  let activeExperience = current.activeExperience
  if (activeExperience) {
    const exists =
      activeExperience.section === 'internships'
        ? internItems.some((item) => item.id === activeExperience!.entryId)
        : personalItems.some((item) => item.id === activeExperience!.entryId)
    if (!exists) activeExperience = null
  }
  if (!activeExperience) {
    if (internshipId) {
      activeExperience = { section: 'internships', entryId: internshipId }
    } else if (personalId) {
      activeExperience = { section: 'personal', entryId: personalId }
    }
  }

  let activeProject = current.activeProject
  if (
    activeProject &&
    !findSubProject(doc, activeProject.section, activeProject.entryId, activeProject.projectId)
  ) {
    activeProject = null
  }
  if (!activeProject && activeExperience) {
    const entry =
      activeExperience.section === 'internships'
        ? internItems.find((item) => item.id === activeExperience!.entryId)
        : personalItems.find((item) => item.id === activeExperience!.entryId)
    const firstProj = entry?.projects[0]
    if (firstProj) {
      activeProject = {
        section: activeExperience.section,
        entryId: activeExperience.entryId,
        projectId: firstProj.id,
      }
    }
  }

  let bulletHost = current.bulletHost
  if (bulletHost && !hasBulletHost(doc, bulletHost)) {
    bulletHost = activeProject ? { kind: 'project', ...activeProject } : { kind: 'skills' }
  }
  if (!bulletHost) {
    bulletHost = activeProject ? { kind: 'project', ...activeProject } : { kind: 'skills' }
  }

  let bullet = current.bullet
  if (bullet) {
    const list = getBulletsForHost(doc, bullet.host)
    if (!list.some((item) => item.id === bullet!.bulletId)) {
      bullet = null
    }
  }

  return {
    educationId,
    internshipId,
    personalId,
    activeExperience,
    activeProject,
    bulletHost,
    bullet,
  }
}

export function getBulletUndoStatus(state: WorkspaceRuntimeState): BulletUndoStatus {
  const top = state.bulletUndoStack[state.bulletUndoStack.length - 1]
  if (!top) {
    return { hasDeleted: false, canRestore: false, blockedByDeletedProject: false }
  }
  const doc = getActiveSnapshot(state.workspace).document
  const hostExists = hasBulletHost(doc, top.host)
  return {
    hasDeleted: true,
    canRestore: hostExists,
    blockedByDeletedProject: !hostExists,
  }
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
    mutationOptions?: { recordTextUndo?: boolean },
  ) => {
    const recordTextUndo = mutationOptions?.recordTextUndo ?? true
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
      selection: reconcileSelection(previousDoc, prev.selection),
      saveStatus: {
        kind: 'saving',
        message: '保存中...',
        updatedAt: timestamp,
      },
    }))
    scheduleSave()
    return true
  }

  // --- Selection actions ---

  const selectEducation = (educationId: string) => {
    store.setState((prev) => {
      if (prev.selection.educationId === educationId) return prev
      return {
        ...prev,
        selection: {
          ...prev.selection,
          educationId,
        },
      }
    })
  }

  const selectExperience = (section: ExperienceSectionKey, entryId: string) => {
    const doc = getActiveSnapshot(store.state.workspace).document
    const entry =
      section === 'internships'
        ? doc.sections.internships.items.find((item) => item.id === entryId)
        : doc.sections.personal.items.find((item) => item.id === entryId)
    if (!entry) return

    const firstProj = entry.projects[0]
    const activeProject: SelectedProjectRef | null = firstProj
      ? { section, entryId, projectId: firstProj.id }
      : null

    store.setState((prev) => ({
      ...prev,
      selection: {
        ...prev.selection,
        internshipId: section === 'internships' ? entryId : prev.selection.internshipId,
        personalId: section === 'personal' ? entryId : prev.selection.personalId,
        activeExperience: { section, entryId },
        activeProject,
        bulletHost: activeProject ? { kind: 'project', ...activeProject } : prev.selection.bulletHost,
        bullet: null,
      },
    }))
  }

  const selectProject = (section: ExperienceSectionKey, entryId: string, projectId: string) => {
    const activeProject: SelectedProjectRef = { section, entryId, projectId }
    store.setState((prev) => {
      const sameProject =
        prev.selection.activeProject?.section === section &&
        prev.selection.activeProject.entryId === entryId &&
        prev.selection.activeProject.projectId === projectId &&
        prev.selection.bulletHost?.kind === 'project'
      if (sameProject && prev.selection.bullet === null) return prev
      return {
        ...prev,
        selection: {
          ...prev.selection,
          internshipId: section === 'internships' ? entryId : prev.selection.internshipId,
          personalId: section === 'personal' ? entryId : prev.selection.personalId,
          activeExperience: { section, entryId },
          activeProject,
          bulletHost: { kind: 'project', ...activeProject },
          bullet:
            prev.selection.bullet &&
            prev.selection.bullet.host.kind === 'project' &&
            prev.selection.bullet.host.projectId === projectId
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
          ...prev.selection,
          internshipId: host.section === 'internships' ? host.entryId : prev.selection.internshipId,
          personalId: host.section === 'personal' ? host.entryId : prev.selection.personalId,
          activeExperience: { section: host.section, entryId: host.entryId },
          activeProject: {
            section: host.section,
            entryId: host.entryId,
            projectId: host.projectId,
          },
          bulletHost: host,
          bullet: { host, bulletId },
        },
      }
    })
  }

  // --- Education CRUD + Undo ---

  const addEducationEntry = () => {
    const newEntry = createNewEducationEntry()
    const timestamp = now()
    store.setState((prev) => {
      const doc = getActiveSnapshot(prev.workspace).document
      const selectedIdx = doc.sections.education.items.findIndex(
        (item) => item.id === prev.selection.educationId,
      )
      const insertIndex = selectedIdx >= 0 ? selectedIdx : 0
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (currentDoc) => insertEducationEntry(currentDoc, newEntry, insertIndex),
        timestamp,
      )
      return {
        ...prev,
        workspace: nextWorkspace,
        selection: {
          ...prev.selection,
          educationId: newEntry.id,
        },
        pendingFocus: nextFocus(`edu-school:${newEntry.id}`),
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
  }

  const deleteSelectedEducation = () => {
    const { selection, workspace } = store.state
    if (!selection.educationId) return
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeEducationEntry(doc, selection.educationId)
    if (!removed) return

    const timestamp = now()
    store.setState((prev) => ({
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
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const restoreDeletedEducation = () => {
    const { educationUndoStack } = store.state
    if (educationUndoStack.length === 0) return
    const lastDeleted = educationUndoStack[educationUndoStack.length - 1]!
    const timestamp = now()

    store.setState((prev) => {
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (doc) => insertEducationEntry(doc, lastDeleted.entry, lastDeleted.index),
        timestamp,
      )
      return {
        ...prev,
        workspace: nextWorkspace,
        revision: prev.revision + 1,
        educationUndoStack: prev.educationUndoStack.slice(0, -1),
        selection: {
          ...prev.selection,
          educationId: lastDeleted.entry.id,
        },
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
  }

  // --- Experience & Subproject CRUD + Undo ---

  const addInternshipEntry = () => {
    const entry = createNewInternshipEntry()
    const firstProj = entry.projects[0]!
    const timestamp = now()
    store.setState((prev) => {
      const doc = getActiveSnapshot(prev.workspace).document
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (currentDoc) => insertInternshipEntry(currentDoc, entry, doc.sections.internships.items.length),
        timestamp,
      )
      const activeProject: SelectedProjectRef = {
        section: 'internships',
        entryId: entry.id,
        projectId: firstProj.id,
      }
      return {
        ...prev,
        workspace: nextWorkspace,
        selection: {
          ...prev.selection,
          internshipId: entry.id,
          activeExperience: { section: 'internships', entryId: entry.id },
          activeProject,
          bulletHost: { kind: 'project', ...activeProject },
          bullet: null,
        },
        pendingFocus: nextFocus(`internship-company:${entry.id}`),
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
  }

  const deleteSelectedInternship = () => {
    const { selection, workspace } = store.state
    if (!selection.internshipId) return
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeInternshipEntry(doc, selection.internshipId)
    if (!removed) return

    const timestamp = now()
    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      experienceUndoStack: [
        ...prev.experienceUndoStack,
        { kind: 'internship', entry: removed.entry, index: removed.index },
      ],
      selection: reconcileSelection(nextDoc, prev.selection),
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const addPersonalEntry = () => {
    const entry = createNewPersonalProjectEntry()
    const firstProj = entry.projects[0]!
    const timestamp = now()
    store.setState((prev) => {
      const doc = getActiveSnapshot(prev.workspace).document
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (currentDoc) => insertPersonalEntry(currentDoc, entry, doc.sections.personal.items.length),
        timestamp,
      )
      const activeProject: SelectedProjectRef = {
        section: 'personal',
        entryId: entry.id,
        projectId: firstProj.id,
      }
      return {
        ...prev,
        workspace: nextWorkspace,
        selection: {
          ...prev.selection,
          personalId: entry.id,
          activeExperience: { section: 'personal', entryId: entry.id },
          activeProject,
          bulletHost: { kind: 'project', ...activeProject },
          bullet: null,
        },
        pendingFocus: nextFocus(`personal-title:${entry.id}`),
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
  }

  const deleteSelectedPersonal = () => {
    const { selection, workspace } = store.state
    if (!selection.personalId) return
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removePersonalEntry(doc, selection.personalId)
    if (!removed) return

    const timestamp = now()
    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      experienceUndoStack: [
        ...prev.experienceUndoStack,
        { kind: 'personal', entry: removed.entry, index: removed.index },
      ],
      selection: reconcileSelection(nextDoc, prev.selection),
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const addSubProject = () => {
    const { selection, workspace } = store.state
    const targetExp = selection.activeExperience
    if (!targetExp) return

    const doc = getActiveSnapshot(workspace).document
    const entries =
      targetExp.section === 'internships'
        ? doc.sections.internships.items
        : doc.sections.personal.items
    const entry = entries.find((item) => item.id === targetExp.entryId)
    if (!entry) return

    const newProject = createNewSubProject()
    const currentIdx =
      selection.activeProject &&
      selection.activeProject.section === targetExp.section &&
      selection.activeProject.entryId === targetExp.entryId
        ? entry.projects.findIndex((p) => p.id === selection.activeProject!.projectId)
        : -1
    const insertIndex = currentIdx >= 0 ? currentIdx + 1 : entry.projects.length
    const timestamp = now()

    store.setState((prev) => {
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (currentDoc) =>
          insertSubProject(currentDoc, targetExp.section, targetExp.entryId, newProject, insertIndex),
        timestamp,
      )
      const activeProject: SelectedProjectRef = {
        section: targetExp.section,
        entryId: targetExp.entryId,
        projectId: newProject.id,
      }
      return {
        ...prev,
        workspace: nextWorkspace,
        selection: {
          ...prev.selection,
          activeProject,
          bulletHost: { kind: 'project', ...activeProject },
          bullet: null,
        },
        pendingFocus: nextFocus(`project-title:${newProject.id}`),
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
  }

  const deleteSelectedSubProject = () => {
    const { selection, workspace } = store.state
    const targetProj = selection.activeProject
    if (!targetProj) return

    const doc = getActiveSnapshot(workspace).document

    // If a personal project only has a single subproject block, delete the entire personal project entry
    if (targetProj.section === 'personal') {
      const entry = doc.sections.personal.items.find((item) => item.id === targetProj.entryId)
      if (entry && entry.projects.length <= 1) {
        const { nextDoc, removed } = removePersonalEntry(doc, entry.id)
        if (!removed) return
        const timestamp = now()
        store.setState((prev) => ({
          ...prev,
          workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
          experienceUndoStack: [
            ...prev.experienceUndoStack,
            { kind: 'personal', entry: removed.entry, index: removed.index },
          ],
          selection: reconcileSelection(nextDoc, prev.selection),
          saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
        }))
        scheduleSave()
        return
      }
    }

    const { nextDoc, removed } = removeSubProject(
      doc,
      targetProj.section,
      targetProj.entryId,
      targetProj.projectId,
    )
    if (!removed) return

    const timestamp = now()
    store.setState((prev) => ({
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
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const restoreDeletedExperience = (): boolean => {
    const { experienceUndoStack, workspace } = store.state
    if (experienceUndoStack.length === 0) return false
    const top = experienceUndoStack[experienceUndoStack.length - 1]!
    const doc = getActiveSnapshot(workspace).document
    const timestamp = now()

    if (top.kind === 'subproject') {
      const entries =
        top.section === 'internships'
          ? doc.sections.internships.items
          : doc.sections.personal.items
      if (!entries.some((item) => item.id === top.entryId)) {
        return false
      }
      const nextDoc = insertSubProject(doc, top.section, top.entryId, top.project, top.index)
      const activeProject: SelectedProjectRef = {
        section: top.section,
        entryId: top.entryId,
        projectId: top.project.id,
      }
      store.setState((prev) => ({
        ...prev,
        workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
        revision: prev.revision + 1,
        experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
        selection: {
          ...prev.selection,
          internshipId: top.section === 'internships' ? top.entryId : prev.selection.internshipId,
          personalId: top.section === 'personal' ? top.entryId : prev.selection.personalId,
          activeExperience: { section: top.section, entryId: top.entryId },
          activeProject,
          bulletHost: { kind: 'project', ...activeProject },
          bullet: null,
        },
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }))
      scheduleSave()
      return true
    }

    if (top.kind === 'internship') {
      const nextDoc = insertInternshipEntry(doc, top.entry, top.index)
      const firstProj = top.entry.projects[0]
      const activeProject: SelectedProjectRef | null = firstProj
        ? { section: 'internships', entryId: top.entry.id, projectId: firstProj.id }
        : null
      store.setState((prev) => ({
        ...prev,
        workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
        revision: prev.revision + 1,
        experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
        selection: {
          ...prev.selection,
          internshipId: top.entry.id,
          activeExperience: { section: 'internships', entryId: top.entry.id },
          activeProject,
          bulletHost: activeProject ? { kind: 'project', ...activeProject } : prev.selection.bulletHost,
          bullet: null,
        },
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }))
      scheduleSave()
      return true
    }

    const nextDoc = insertPersonalEntry(doc, top.entry, top.index)
    const firstProj = top.entry.projects[0]
    const activeProject: SelectedProjectRef | null = firstProj
      ? { section: 'personal', entryId: top.entry.id, projectId: firstProj.id }
      : null
    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      revision: prev.revision + 1,
      experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
      selection: {
        ...prev.selection,
        personalId: top.entry.id,
        activeExperience: { section: 'personal', entryId: top.entry.id },
        activeProject,
        bulletHost: activeProject ? { kind: 'project', ...activeProject } : prev.selection.bulletHost,
        bullet: null,
      },
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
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
    const timestamp = now()

    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(
        prev.workspace,
        (currentDoc) => insertBullet(currentDoc, host, newBullet, currentList.length),
        timestamp,
      ),
      selection: {
        ...prev.selection,
        bullet: { host, bulletId: newBullet.id },
      },
      pendingFocus: nextFocus(`bullet:${newBullet.id}`),
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const deleteSelectedBullet = () => {
    const { selection, workspace } = store.state
    if (!selection.bullet) return
    const { host, bulletId } = selection.bullet
    const doc = getActiveSnapshot(workspace).document
    const { nextDoc, removed } = removeBullet(doc, host, bulletId)
    if (!removed) return

    const timestamp = now()
    store.setState((prev) => ({
      ...prev,
      workspace: updateActiveDocument(prev.workspace, () => nextDoc, timestamp),
      bulletUndoStack: [
        ...prev.bulletUndoStack,
        { host, bullet: removed.bullet, index: removed.index },
      ],
      selection: {
        ...prev.selection,
        bullet: null,
      },
      saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
    }))
    scheduleSave()
  }

  const restoreDeletedBullet = (): boolean => {
    const status = getBulletUndoStatus(store.state)
    if (!status.canRestore) return false

    const { bulletUndoStack } = store.state
    const top = bulletUndoStack[bulletUndoStack.length - 1]!
    const timestamp = now()

    store.setState((prev) => {
      const nextWorkspace = updateActiveDocument(
        prev.workspace,
        (doc) => insertBullet(doc, top.host, top.bullet, top.index),
        timestamp,
      )
      const nextActiveProject: SelectedProjectRef | null =
        top.host.kind === 'project'
          ? {
              section: top.host.section,
              entryId: top.host.entryId,
              projectId: top.host.projectId,
            }
          : null

      return {
        ...prev,
        workspace: nextWorkspace,
        revision: prev.revision + 1,
        bulletUndoStack: prev.bulletUndoStack.slice(0, -1),
        selection: {
          ...prev.selection,
          activeProject: nextActiveProject,
          bulletHost: top.host,
          bullet: { host: top.host, bulletId: top.bullet.id },
        },
        saveStatus: { kind: 'saving', message: '保存中...', updatedAt: timestamp },
      }
    })
    scheduleSave()
    return true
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
    clearPendingFocus,
    resetForLoadedWorkspace,
    flush,
    dispose,
  }
}

export type WorkspaceController = ReturnType<typeof createWorkspaceController>
export { getActiveSnapshot }
