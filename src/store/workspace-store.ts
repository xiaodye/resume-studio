import { createStore } from '@tanstack/store'

import { createDefaultResumeDocument } from '@/domain/default-template'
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
import { normalizeResumeTitle } from '@/domain/resume-record'
import {
  type BulletItem,
  type EducationEntry,
  type InternshipEntry,
  type LayoutSettings,
  type LogoAsset,
  type PersonalProjectEntry,
  type ResumeDocument,
  type ResumeRecord,
  type ResumeSnapshot,
  type SubProject,
  type WorkspaceStoreData,
  layoutSettingsSchema,
} from '@/domain/resume-schema'

import { focusTargetId } from './focus-target'
import { type ResumeRepository } from './resume-repository'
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
  record: ResumeRecord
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
  record: ResumeRecord
  repository: ResumeRepository
  debounceMs?: number
  now?: () => string
}

export interface BulletUndoStatus {
  canRestore: boolean
  blockedByDeletedProject: boolean
}

export type RenameTitleResult =
  | { ok: true; title: string; changed: boolean; persisted: boolean }
  | { ok: false; error: string }

const MAX_TEXT_UNDO_DEPTH = 50
const DEFAULT_SAVE_FAILED_MESSAGE = '浏览器存储空间不足或不可用，更改暂未写入本机，请及时导出备份'

function makeSavingStatus(updatedAt: string): SaveStatus {
  return { kind: 'saving', message: '保存中...', updatedAt }
}

export function getActiveSnapshot(record: ResumeRecord): ResumeSnapshot {
  return {
    document: record.document,
    settings: record.settings,
    updatedAt: record.updatedAt,
  }
}

export function toWorkspaceStoreData(record: ResumeRecord): WorkspaceStoreData {
  return {
    schemaVersion: 1,
    draft: getActiveSnapshot(record),
  }
}

export function getBulletUndoStatus(state: WorkspaceRuntimeState): BulletUndoStatus {
  const top = state.bulletUndoStack[state.bulletUndoStack.length - 1]
  if (!top) {
    return { canRestore: false, blockedByDeletedProject: false }
  }
  const hostExists = hasBulletHost(state.record.document, top.host)
  return {
    canRestore: hostExists,
    blockedByDeletedProject: !hostExists,
  }
}

export function canRestoreTopExperience(state: WorkspaceRuntimeState): boolean {
  const top = state.experienceUndoStack[state.experienceUndoStack.length - 1]
  if (!top) return false
  if (top.kind !== 'subproject') return true
  return findExperienceEntry(state.record.document, top.section, top.entryId) !== null
}

function updateRecordDocument(
  record: ResumeRecord,
  updater: (doc: ResumeDocument) => ResumeDocument,
  updatedAt: string,
): ResumeRecord {
  return {
    ...record,
    document: updater(record.document),
    updatedAt,
  }
}

function updateRecordSettings(
  record: ResumeRecord,
  updater: (settings: LayoutSettings) => LayoutSettings,
  updatedAt: string,
): ResumeRecord {
  return {
    ...record,
    settings: updater(record.settings),
    updatedAt,
  }
}

function resolveInitialSaveStatus(record: ResumeRecord, repository: ResumeRepository): SaveStatus {
  const health = repository.getHealth()
  if (health.degraded) {
    return {
      kind: 'degraded',
      message: health.reason ?? DEFAULT_SAVE_FAILED_MESSAGE,
      updatedAt: record.updatedAt,
    }
  }
  return {
    kind: 'saved',
    message: '已自动保存到本机',
    updatedAt: record.updatedAt,
  }
}

export function createWorkspaceController(options: WorkspaceControllerOptions) {
  const { repository } = options
  const debounceMs = options.debounceMs ?? 350
  const now = options.now ?? (() => new Date().toISOString())
  const initialRecord = structuredClone(options.record)

  const store = createStore<WorkspaceRuntimeState>({
    record: initialRecord,
    revision: 1,
    saveStatus: resolveInitialSaveStatus(initialRecord, repository),
    textUndoStack: [],
    selection: createInitialSelection(initialRecord.document),
    educationUndoStack: [],
    experienceUndoStack: [],
    bulletUndoStack: [],
    pendingFocus: null,
  })

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let hasPendingSave = false
  let saveSeq = 0
  let activeWritePromise: Promise<boolean> | null = null
  let needsAnotherWrite = false
  let focusNonce = 0

  const nextFocus = (focusId: string): PendingFocusRequest => {
    focusNonce += 1
    return { focusId, nonce: focusNonce }
  }

  const runSerializedWrite = (): Promise<boolean> => {
    if (activeWritePromise) {
      needsAnotherWrite = true
      return activeWritePromise
    }

    const execute = async (): Promise<boolean> => {
      let lastSucceeded = true
      try {
        do {
          needsAnotherWrite = false
          const targetSeq = saveSeq
          const recordToSave = store.state.record
          try {
            await repository.save(recordToSave)
            const health = repository.getHealth()
            if (health.degraded) {
              lastSucceeded = false
              store.setState((prev) => ({
                ...prev,
                saveStatus: {
                  kind: 'degraded',
                  message: health.reason ?? DEFAULT_SAVE_FAILED_MESSAGE,
                  updatedAt: recordToSave.updatedAt,
                },
              }))
            } else {
              lastSucceeded = true
              if (saveSeq === targetSeq && !hasPendingSave) {
                store.setState((prev) => ({
                  ...prev,
                  saveStatus: {
                    kind: 'saved',
                    message: '已自动保存到本机',
                    updatedAt: recordToSave.updatedAt,
                  },
                }))
              }
            }
          } catch {
            lastSucceeded = false
            store.setState((prev) => ({
              ...prev,
              saveStatus: {
                kind: 'degraded',
                message: DEFAULT_SAVE_FAILED_MESSAGE,
              },
            }))
          }
        } while (needsAnotherWrite)
      } finally {
        activeWritePromise = null
      }

      return lastSucceeded
    }

    const promise = execute()
    activeWritePromise = promise
    return promise
  }

  const persistNow = (): Promise<boolean> => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    hasPendingSave = false
    return runSerializedWrite()
  }

  const scheduleSave = () => {
    saveSeq += 1
    hasPendingSave = true
    if (saveTimer !== null) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      void persistNow()
    }, debounceMs)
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
      const prevDoc = prev.record.document
      return {
        ...prev,
        record: updateRecordDocument(prev.record, updater, timestamp),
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
      record: updateRecordDocument(prev.record, () => previousDoc, timestamp),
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
    const doc = store.state.record.document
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
      const doc = prev.record.document
      const selectedIdx = doc.sections.education.items.findIndex(
        (item) => item.id === prev.selection.educationId,
      )
      const insertIndex = selectedIdx >= 0 ? selectedIdx : 0
      return {
        ...prev,
        record: updateRecordDocument(
          prev.record,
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
    const { selection, record } = store.state
    if (!selection.educationId) return
    const { nextDoc, removed } = removeEducationEntry(record.document, selection.educationId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
      record: updateRecordDocument(
        prev.record,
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
    const doc = store.state.record.document
    const { nextDoc, removed } = removePersonalEntry(doc, personalId)
    if (!removed) return
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
      const doc = prev.record.document
      return {
        ...prev,
        record: updateRecordDocument(
          prev.record,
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
    const { selection, record } = store.state
    if (!selection.internshipId) return
    const { nextDoc, removed } = removeInternshipEntry(record.document, selection.internshipId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
      const doc = prev.record.document
      return {
        ...prev,
        record: updateRecordDocument(
          prev.record,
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
    const { selection, record } = store.state
    const targetExp = selection.activeExperience
    if (!targetExp) return

    const entry = findExperienceEntry(record.document, targetExp.section, targetExp.entryId)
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
      record: updateRecordDocument(
        prev.record,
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
    const { selection, record } = store.state
    const targetProj = selection.activeProject
    if (!targetProj) return

    const doc = record.document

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
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
    const { experienceUndoStack, record } = store.state
    const top = experienceUndoStack[experienceUndoStack.length - 1]!
    const doc = record.document

    if (top.kind === 'subproject') {
      const nextDoc = insertSubProject(doc, top.section, top.entryId, top.project, top.index)
      commitDocumentState((prev, timestamp) => ({
        ...prev,
        record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
      revision: prev.revision + 1,
      experienceUndoStack: prev.experienceUndoStack.slice(0, -1),
      selection: applyExperienceSelection(prev.selection, section, top.entry.id, firstProjId),
      saveStatus: makeSavingStatus(timestamp),
    }))
    return true
  }

  // --- Bullet CRUD + Undo (projects & skills) ---

  const addBullet = () => {
    const { selection, record } = store.state
    const host = selection.bulletHost
    if (!host) return
    const doc = record.document
    if (!hasBulletHost(doc, host)) return

    const newBullet = createNewBullet(host.kind === 'skills')
    const currentList = getBulletsForHost(doc, host)

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordDocument(
        prev.record,
        (currentDoc) => insertBullet(currentDoc, host, newBullet, currentList.length),
        timestamp,
      ),
      selection: { ...prev.selection, bullet: { host, bulletId: newBullet.id } },
      pendingFocus: nextFocus(focusTargetId.bullet(newBullet.id)),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const deleteSelectedBullet = () => {
    const { selection, record } = store.state
    if (!selection.bullet) return
    const { host, bulletId } = selection.bullet
    const { nextDoc, removed } = removeBullet(record.document, host, bulletId)
    if (!removed) return

    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordDocument(prev.record, () => nextDoc, timestamp),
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
        record: updateRecordDocument(
          prev.record,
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
      record: updateRecordDocument(
        prev.record,
        (doc) => applyExperienceLogoMutation(doc, section, entryId, logo),
        timestamp,
      ),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const setPortraitPhoto = (photoDataUrl: string | null) => {
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: {
        ...prev.record,
        document: applyPortraitPhotoMutation(prev.record.document, photoDataUrl),
        settings: {
          ...prev.record.settings,
          showPhoto: photoDataUrl !== null,
        },
        updatedAt: timestamp,
      },
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const setShowPhoto = (showPhoto: boolean) => {
    updateLayoutSettings({ showPhoto })
  }

  const updateLayoutSettings = (patch: Partial<LayoutSettings>) => {
    commitDocumentState((prev, timestamp) => ({
      ...prev,
      record: updateRecordSettings(
        prev.record,
        (current) => layoutSettingsSchema.parse({ ...current, ...patch }),
        timestamp,
      ),
      saveStatus: makeSavingStatus(timestamp),
    }))
  }

  const clearPendingFocus = () => {
    store.setState((prev) => (prev.pendingFocus ? { ...prev, pendingFocus: null } : prev))
  }

  const resetForLoadedRecord = (nextRecord: ResumeRecord) => {
    saveSeq += 1
    store.setState((prev) => ({
      ...prev,
      record: nextRecord,
      revision: prev.revision + 1,
      textUndoStack: [],
      educationUndoStack: [],
      experienceUndoStack: [],
      bulletUndoStack: [],
      selection: createInitialSelection(nextRecord.document),
      pendingFocus: null,
    }))
  }

  const resetToDefaultTemplate = (): Promise<boolean> => {
    const current = store.state.record
    const nextRecord: ResumeRecord = {
      ...current,
      document: createDefaultResumeDocument(),
      updatedAt: now(),
    }
    resetForLoadedRecord(nextRecord)
    return persistNow()
  }

  const importWorkspace = (nextWorkspace: WorkspaceStoreData): Promise<boolean> => {
    const current = store.state.record
    const nextRecord: ResumeRecord = {
      ...current,
      document: nextWorkspace.draft.document,
      settings: nextWorkspace.draft.settings,
      updatedAt: now(),
    }
    resetForLoadedRecord(nextRecord)
    return persistNow()
  }

  const renameTitle = async (rawTitle: string): Promise<RenameTitleResult> => {
    const normalized = normalizeResumeTitle(rawTitle)
    if (!normalized) {
      return { ok: false, error: '简历标题不能为空' }
    }
    if (normalized === store.state.record.title) {
      return { ok: true, title: normalized, changed: false, persisted: true }
    }

    const timestamp = now()
    saveSeq += 1
    store.setState((prev) => ({
      ...prev,
      record: {
        ...prev.record,
        title: normalized,
        updatedAt: timestamp,
      },
      saveStatus: makeSavingStatus(timestamp),
    }))
    const persisted = await persistNow()
    return { ok: true, title: normalized, changed: true, persisted }
  }

  const flush = (): Promise<boolean> => {
    if (hasPendingSave || saveTimer !== null) {
      return persistNow()
    }
    return activeWritePromise ?? Promise.resolve(true)
  }

  const dispose = () => {
    void flush()
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
  }

  return {
    store,
    getActiveSnapshot: () => getActiveSnapshot(store.state.record),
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
    resetToDefaultTemplate,
    importWorkspace,
    renameTitle,
    flush,
    dispose,
  }
}

export type WorkspaceController = ReturnType<typeof createWorkspaceController>
export type { SelectedBulletRef, SelectedExperienceRef, WorkspaceSelection }
