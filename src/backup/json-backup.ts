import { DEFAULT_UNTITLED_RESUME_TITLE, normalizeResumeTitle } from '@/domain/resume-record'
import {
  type ResumeDocument,
  type ResumeRecord,
  type WorkspaceStoreData,
  workspaceStoreSchema,
} from '@/domain/resume-schema'
import { richTextToPlainText } from '@/rich-text/inline-dom'

const ILLEGAL_FILENAME_CHARS_RE = /[\\/:*?"<>|\s]+/g

export interface WorkspaceBackupSummary {
  name: string
  title?: string
  updatedAt: string
}

export type ParseWorkspaceBackupResult =
  | {
      ok: true
      workspace: WorkspaceStoreData
      summary: WorkspaceBackupSummary
    }
  | {
      ok: false
      error: string
    }

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function extractLocalDateParts(date: Date) {
  return {
    year: date.getFullYear(),
    month: pad2(date.getMonth() + 1),
    day: pad2(date.getDate()),
    hours: pad2(date.getHours()),
    minutes: pad2(date.getMinutes()),
  }
}

export function sanitizeBackupName(rawName: string): string {
  const sanitized = rawName
    .trim()
    .replace(ILLEGAL_FILENAME_CHARS_RE, '-')
    .replace(/^-+|-+$/g, '')
  return sanitized || '未命名'
}

export function formatBackupTimestamp(date: Date): string {
  const { year, month, day, hours, minutes } = extractLocalDateParts(date)
  return `${year}${month}${day}-${hours}${minutes}`
}

export function formatBackupUpdatedAt(isoString: string): string {
  const trimmed = isoString.trim()
  if (!trimmed) return '未知时间'
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return trimmed
  const { year, month, day, hours, minutes } = extractLocalDateParts(parsed)
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

export function buildBackupFilename(
  doc: ResumeDocument,
  date: Date = new Date(),
  title?: string,
): string {
  const identifier = normalizeResumeTitle(title ?? '') ?? richTextToPlainText(doc.header.name)
  const safeName = sanitizeBackupName(identifier)
  return `${safeName}-简历备份-${formatBackupTimestamp(date)}.json`
}

export function resolveImportedResumeTitle(options: {
  backupTitle?: string
  document: ResumeDocument
  filename?: string
}): string {
  const fromBackupTitle = normalizeResumeTitle(options.backupTitle ?? '')
  if (fromBackupTitle) return fromBackupTitle

  const fromName = normalizeResumeTitle(richTextToPlainText(options.document.header.name))
  if (fromName) return fromName

  const stem = (options.filename ?? '').replace(/\.json$/i, '')
  const fromFilename = normalizeResumeTitle(stem)
  if (fromFilename) return fromFilename

  return DEFAULT_UNTITLED_RESUME_TITLE
}

export function serializeWorkspaceBackup(workspace: WorkspaceStoreData): string {
  return JSON.stringify(workspace, null, 2)
}

export function parseWorkspaceBackupJson(rawText: string): ParseWorkspaceBackupResult {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(rawText)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON' }
  }

  if (parsedJson === null || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
    return { ok: false, error: '文件格式无效：根节点必须是 JSON 对象' }
  }

  if ('schemaVersion' in parsedJson && parsedJson.schemaVersion !== 1) {
    return {
      ok: false,
      error: `备份版本不兼容（仅支持版本 1，当前文件版本为 ${String(parsedJson.schemaVersion)}）`,
    }
  }

  const result = workspaceStoreSchema.safeParse(parsedJson)
  if (!result.success) {
    const firstIssue = result.error.issues[0]
    const path = firstIssue?.path.map(String).join('.') ?? ''
    if (path === 'schemaVersion') {
      return { ok: false, error: '备份版本不兼容或缺少 schemaVersion 字段' }
    }
    return {
      ok: false,
      error: path
        ? `缺少或非法字段：${path}`
        : `备份数据结构无效：${firstIssue?.message ?? '格式错误'}`,
    }
  }

  const name = richTextToPlainText(result.data.draft.document.header.name).trim() || '未命名'
  const normalizedTitle = normalizeResumeTitle(result.data.title ?? '') ?? undefined
  const { title: _rawTitle, ...baseWorkspace } = result.data
  return {
    ok: true,
    workspace: normalizedTitle ? { ...baseWorkspace, title: normalizedTitle } : baseWorkspace,
    summary: {
      name,
      title: normalizedTitle,
      updatedAt: result.data.draft.updatedAt,
    },
  }
}

export function readTextFile(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text()
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'))
    reader.readAsText(file, 'utf-8')
  })
}

export async function readWorkspaceBackupFile(file: File): Promise<ParseWorkspaceBackupResult> {
  let rawText: string
  try {
    rawText = await readTextFile(file)
  } catch {
    return { ok: false, error: '无法读取所选文件，请重试' }
  }
  return parseWorkspaceBackupJson(rawText)
}

export function triggerJsonDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

export function exportResumeRecordBackup(
  record: ResumeRecord,
  onDownloadFile?: (filename: string, content: string) => void,
): string {
  const filename = buildBackupFilename(record.document, new Date(), record.title)
  const content = serializeWorkspaceBackup({
    schemaVersion: 1,
    title: record.title,
    draft: {
      document: record.document,
      settings: record.settings,
      updatedAt: record.updatedAt,
    },
  })
  if (onDownloadFile) {
    onDownloadFile(filename, content)
  } else {
    triggerJsonDownload(filename, content)
  }
  return filename
}
