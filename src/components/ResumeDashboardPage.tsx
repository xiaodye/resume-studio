import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  addToast,
} from '@heroui/react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  AlertTriangle,
  Copy,
  FilePlus2,
  FileText,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { type KeyboardEvent, useEffect, useState } from 'react'

import {
  buildBackupFilename,
  formatBackupUpdatedAt,
  serializeWorkspaceBackup,
  triggerJsonDownload,
} from '@/backup/json-backup'
import { BackupHintBanner } from '@/components/BackupHintBanner'
import {
  CONTROL_BTN_CLASS,
  PRIMARY_BTN_CLASS,
  UI_ICON_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import {
  createNextUntitledResumeTitle,
  normalizeResumeTitle,
  toResumeSummary,
} from '@/domain/resume-record'
import { type ResumeRecord } from '@/domain/resume-schema'
import { type RepositoryHealth, type ResumeRepository } from '@/store/resume-repository'
import { toWorkspaceStoreData } from '@/store/workspace-store'

export interface ResumeDashboardPageProps {
  repository: ResumeRepository
  onDownloadFile?: (filename: string, content: string) => void
}

interface RenameResumeModalProps {
  record: ResumeRecord | null
  onClose: () => void
  onSubmit: (id: string, nextTitle: string) => Promise<void>
}

function RenameResumeModal({ record, onClose, onSubmit }: RenameResumeModalProps) {
  const [titleInput, setTitleInput] = useState(record?.title ?? '')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleConfirm = async () => {
    if (!record || submitting) return
    const normalized = normalizeResumeTitle(titleInput)
    if (!normalized) {
      setErrorMessage('简历标题不能为空')
      return
    }
    setErrorMessage(null)
    setSubmitting(true)
    try {
      await onSubmit(record.id, normalized)
    } catch {
      setErrorMessage('重命名失败，请重试')
      setSubmitting(false)
      return
    }
    setSubmitting(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    event.preventDefault()
    void handleConfirm()
  }

  return (
    <Modal
      isOpen={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      placement="center"
      size="sm"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
              <Pencil className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
              <span>重命名简历</span>
            </ModalHeader>
            <ModalBody className="gap-2">
              <Input
                autoFocus
                size="sm"
                variant="bordered"
                label="简历名称"
                labelPlacement="outside"
                placeholder="例如：2026 春招 · 字节前端"
                value={titleInput}
                isInvalid={errorMessage !== null}
                errorMessage={errorMessage ?? undefined}
                onValueChange={(value) => {
                  setTitleInput(value)
                  if (errorMessage) setErrorMessage(null)
                }}
                onKeyDown={handleKeyDown}
              />
            </ModalBody>
            <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
              <Button variant="bordered" size="sm" className={CONTROL_BTN_CLASS} onPress={onClose}>
                取消
              </Button>
              <Button
                size="sm"
                className={PRIMARY_BTN_CLASS}
                isLoading={submitting}
                onPress={() => void handleConfirm()}
              >
                保存
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}

interface DeleteResumeModalProps {
  record: ResumeRecord | null
  onClose: () => void
  onExportBackup: (record: ResumeRecord) => void
  onConfirmDelete: (record: ResumeRecord) => Promise<void>
}

function DeleteResumeModal({
  record,
  onClose,
  onExportBackup,
  onConfirmDelete,
}: DeleteResumeModalProps) {
  const [deleting, setDeleting] = useState(false)

  const handleConfirm = async () => {
    if (!record || deleting) return
    setDeleting(true)
    try {
      await onConfirmDelete(record)
    } catch {
      setDeleting(false)
      return
    }
    setDeleting(false)
  }

  return (
    <Modal
      isOpen={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      placement="center"
      size="md"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
              <Trash2
                className="size-4 shrink-0 text-[var(--ui-danger)]"
                strokeWidth={UI_ICON_STROKE}
              />
              <span>删除简历</span>
            </ModalHeader>
            <ModalBody className="gap-3">
              <p className="m-0 text-sm leading-relaxed text-[var(--ui-ink-secondary)]">
                确定要删除简历「
                <span className="font-medium text-[var(--ui-ink)]">{record?.title}</span>
                」吗？该简历的所有内容、证件照与自定义 Logo 将从本机永久移除。
              </p>
              {record ? (
                <BackupHintBanner
                  message="删除操作无法撤销，建议先导出 JSON 备份"
                  onExportBackup={() => onExportBackup(record)}
                />
              ) : null}
            </ModalBody>
            <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
              <Button variant="bordered" size="sm" className={CONTROL_BTN_CLASS} onPress={onClose}>
                取消
              </Button>
              <Button
                color="danger"
                size="sm"
                className="h-8 text-xs font-medium"
                isLoading={deleting}
                onPress={() => void handleConfirm()}
              >
                确认删除
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}

export function ResumeDashboardPage({ repository, onDownloadFile }: ResumeDashboardPageProps) {
  const navigate = useNavigate()
  const [records, setRecords] = useState<ResumeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [health, setHealth] = useState<RepositoryHealth>(() => repository.getHealth())
  const [creating, setCreating] = useState(false)
  const [renamingRecord, setRenamingRecord] = useState<ResumeRecord | null>(null)
  const [deletingRecord, setDeletingRecord] = useState<ResumeRecord | null>(null)

  const refreshRecords = async () => {
    const list = await repository.list()
    setRecords(list)
    setHealth(repository.getHealth())
  }

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        await repository.initialize()
        const list = await repository.list()
        if (!active) return
        setRecords(list)
        setHealth(repository.getHealth())
      } catch {
        if (!active) return
        setRecords([])
        setHealth({
          degraded: true,
          reason: '加载本地简历列表失败，请刷新页面或导出备份',
        })
      }
      if (active) setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [repository])

  const handleCreateResume = async () => {
    if (creating) return
    setCreating(true)
    try {
      const nextTitle = createNextUntitledResumeTitle(records.map((r) => r.title))
      const created = await repository.create({ title: nextTitle })
      setHealth(repository.getHealth())
      void navigate({ to: '/editor/$resumeId', params: { resumeId: created.id } })
    } catch {
      addToast({
        title: '新建简历失败',
        description: '无法创建新简历，请重试',
        color: 'danger',
      })
      setCreating(false)
    }
  }

  const handleDuplicateResume = async (record: ResumeRecord) => {
    try {
      const duplicated = await repository.duplicate(record.id)
      if (!duplicated) return
      await refreshRecords()
      addToast({
        title: '已复制为新简历',
        description: duplicated.title,
        color: 'success',
      })
    } catch {
      addToast({
        title: '复制简历失败',
        description: '请稍后重试',
        color: 'danger',
      })
    }
  }

  const handleRenameSubmit = async (id: string, nextTitle: string) => {
    const updated = await repository.rename(id, nextTitle)
    if (!updated) {
      setRenamingRecord(null)
      return
    }
    await refreshRecords()
    setRenamingRecord(null)
    addToast({
      title: '已重命名简历',
      description: updated.title,
      color: 'success',
    })
  }

  const handleExportRecordBackup = (record: ResumeRecord) => {
    const filename = buildBackupFilename(record.document)
    const content = serializeWorkspaceBackup(toWorkspaceStoreData(record))
    if (onDownloadFile) {
      onDownloadFile(filename, content)
    } else {
      triggerJsonDownload(filename, content)
    }
    addToast({
      title: '已导出 JSON 备份',
      description: filename,
      color: 'success',
    })
  }

  const handleConfirmDelete = async (record: ResumeRecord) => {
    await repository.remove(record.id)
    await refreshRecords()
    setDeletingRecord(null)
    addToast({
      title: '已删除简历',
      description: record.title,
      color: 'success',
    })
  }

  return (
    <div className="min-h-screen bg-[var(--ui-bg)] text-[var(--ui-ink)]">
      <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-3 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-2 sm:px-6">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--ui-accent)] text-sm font-medium text-white select-none"
          >
            简
          </span>
          <div className="flex items-baseline gap-2">
            <h1 className="m-0 text-base leading-none font-medium text-[var(--ui-ink)]">
              简历工坊
            </h1>
            <span className="hidden text-xs font-normal text-[var(--ui-ink-muted)] sm:inline">
              Resume Studio
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className={`${PRIMARY_BTN_CLASS} px-3`}
            isLoading={creating}
            startContent={
              !creating ? (
                <Plus className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
              ) : undefined
            }
            onPress={() => void handleCreateResume()}
          >
            新建简历
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-lg font-medium text-[var(--ui-ink)]">我的简历</h2>
            <p className="m-0 mt-1 text-xs text-[var(--ui-ink-muted)]">
              全部简历仅保存在当前浏览器本地，按最近修改时间排序
            </p>
          </div>
          {!loading && records.length > 0 ? (
            <span className="text-xs text-[var(--ui-ink-muted)]">共 {records.length} 份简历</span>
          ) : null}
        </div>

        {health.degraded ? (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-[var(--ui-warning)]/30 bg-[var(--ui-surface)] px-4 py-3 text-xs text-[var(--ui-warning)]"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={UI_ICON_STROKE} />
            <span>
              {health.reason ??
                '浏览器本地存储不可用，当前仅在内存会话中保存，请及时导出 JSON 备份'}
            </span>
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--ui-ink-muted)]">
            <LoaderCircle className="size-4 animate-spin" strokeWidth={UI_ICON_STROKE} />
            <span>正在加载本地简历...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-6 py-16 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-[var(--ui-surface-subtle)] text-[var(--ui-ink-muted)]">
              <FilePlus2 className="size-5" strokeWidth={UI_ICON_STROKE} />
            </div>
            <h3 className="m-0 text-base font-medium text-[var(--ui-ink)]">还没有简历</h3>
            <p className="m-0 mt-1.5 text-xs text-[var(--ui-ink-muted)]">
              基于默认 A4 模板新建一份简历，开始编辑与导出 PDF
            </p>
            <div className="mt-5 flex justify-center">
              <Button
                size="sm"
                className={`${PRIMARY_BTN_CLASS} px-4`}
                isLoading={creating}
                startContent={
                  !creating ? (
                    <Plus className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
                  ) : undefined
                }
                onPress={() => void handleCreateResume()}
              >
                新建简历
              </Button>
            </div>
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {records.map((record) => {
              const summary = toResumeSummary(record)
              return (
                <li
                  key={record.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] pr-2.5 transition-colors duration-150 hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-subtle)]"
                >
                  <Link
                    to="/editor/$resumeId"
                    params={{ resumeId: record.id }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-4 px-4 py-3.5 text-left no-underline"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]"
                      >
                        <FileText className="size-4" strokeWidth={UI_ICON_STROKE} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--ui-ink)]">
                          {summary.title}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[var(--ui-ink-secondary)]">
                          {summary.target || '暂未填写求职意向'}
                        </div>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-xs text-[var(--ui-ink-muted)] tabular-nums">
                      {formatBackupUpdatedAt(summary.updatedAt)}
                    </span>
                  </Link>

                  <Dropdown>
                    <DropdownTrigger>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        className="size-8 min-w-8 text-[var(--ui-ink-muted)] hover:bg-[var(--ui-surface)] hover:text-[var(--ui-ink)]"
                        aria-label={`更多操作 · ${summary.title}`}
                      >
                        <MoreHorizontal className="size-4" strokeWidth={UI_ICON_STROKE} />
                      </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                      aria-label={`${summary.title} 操作菜单`}
                      onAction={(key) => {
                        if (key === 'duplicate') {
                          void handleDuplicateResume(record)
                        } else if (key === 'rename') {
                          setRenamingRecord(record)
                        } else if (key === 'delete') {
                          setDeletingRecord(record)
                        }
                      }}
                    >
                      <DropdownItem
                        key="duplicate"
                        startContent={
                          <Copy className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
                        }
                      >
                        复制为新简历
                      </DropdownItem>
                      <DropdownItem
                        key="rename"
                        startContent={
                          <Pencil className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
                        }
                      >
                        重命名
                      </DropdownItem>
                      <DropdownItem
                        key="delete"
                        color="danger"
                        className="text-danger"
                        startContent={
                          <Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
                        }
                      >
                        删除
                      </DropdownItem>
                    </DropdownMenu>
                  </Dropdown>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      <RenameResumeModal
        key={renamingRecord?.id ?? 'rename-closed'}
        record={renamingRecord}
        onClose={() => setRenamingRecord(null)}
        onSubmit={handleRenameSubmit}
      />

      <DeleteResumeModal
        key={deletingRecord?.id ?? 'delete-closed'}
        record={deletingRecord}
        onClose={() => setDeletingRecord(null)}
        onExportBackup={handleExportRecordBackup}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  )
}
