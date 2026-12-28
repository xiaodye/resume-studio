import { createDefaultLayoutSettings, createDefaultResumeDocument } from './default-template'
import {
  type LayoutSettings,
  type ResumeDocument,
  type ResumeRecord,
  type ResumeSummary,
  resumeRecordSchema,
} from './resume-schema'

import { richTextToPlainText } from '@/rich-text/inline-dom'

export const DEFAULT_SAMPLE_RESUME_TITLE = '默认示例简历'
export const DEFAULT_UNTITLED_RESUME_TITLE = '未命名简历'
export const DEFAULT_MIGRATED_RESUME_TITLE = '我的简历'

let fallbackIdCounter = 0

export function createResumeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  fallbackIdCounter += 1
  return `resume-${Date.now().toString(36)}-${fallbackIdCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function normalizeResumeTitle(raw: string): string | null {
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function deriveMigratedResumeTitle(doc: ResumeDocument): string {
  const name = richTextToPlainText(doc.header.name).trim()
  return name ? `${name}的简历` : DEFAULT_MIGRATED_RESUME_TITLE
}

export function createDuplicateResumeTitle(sourceTitle: string): string {
  const base = sourceTitle.trim() || DEFAULT_UNTITLED_RESUME_TITLE
  return `${base} (副本)`
}

export function createNextUntitledResumeTitle(existingTitles: Iterable<string>): string {
  const taken = new Set(Array.from(existingTitles, (title) => title.trim()))
  if (!taken.has(DEFAULT_UNTITLED_RESUME_TITLE)) {
    return DEFAULT_UNTITLED_RESUME_TITLE
  }
  let index = 2
  while (taken.has(`${DEFAULT_UNTITLED_RESUME_TITLE} ${index}`)) {
    index += 1
  }
  return `${DEFAULT_UNTITLED_RESUME_TITLE} ${index}`
}

export function toResumeSummary(record: ResumeRecord): ResumeSummary {
  return {
    id: record.id,
    title: record.title,
    target: richTextToPlainText(record.document.header.target).trim(),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

export function createDefaultResumeRecord(options?: {
  id?: string
  title?: string
  document?: ResumeDocument
  settings?: LayoutSettings
  createdAt?: string
  updatedAt?: string
  now?: string
}): ResumeRecord {
  const timestamp = options?.now ?? new Date().toISOString()
  const title = normalizeResumeTitle(options?.title ?? '') ?? DEFAULT_UNTITLED_RESUME_TITLE
  return resumeRecordSchema.parse({
    id: options?.id ?? createResumeId(),
    title,
    document: options?.document ?? createDefaultResumeDocument(),
    settings: options?.settings ?? createDefaultLayoutSettings(),
    createdAt: options?.createdAt ?? timestamp,
    updatedAt: options?.updatedAt ?? timestamp,
  })
}

export function sortResumeRecordsByUpdatedAt(records: ResumeRecord[]): ResumeRecord[] {
  return [...records].sort((a, b) => {
    const timeA = Date.parse(a.updatedAt)
    const timeB = Date.parse(b.updatedAt)
    const validA = Number.isFinite(timeA)
    const validB = Number.isFinite(timeB)
    if (validA && validB && timeA !== timeB) {
      return timeB - timeA
    }
    if (a.updatedAt !== b.updatedAt) {
      return b.updatedAt.localeCompare(a.updatedAt)
    }
    if (a.createdAt !== b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt)
    }
    return a.id.localeCompare(b.id)
  })
}
