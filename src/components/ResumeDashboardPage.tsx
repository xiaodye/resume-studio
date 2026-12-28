import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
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
import { useEffect, useState } from 'react'

import { exportResumeRecordBackup, formatBackupUpdatedAt } from '@/backup/json-backup'
import { DeleteResumeModal, RenameResumeModal } from '@/components/DashboardModals'
import {
  PRIMARY_BTN_CLASS,
  UI_ICON_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { createNextUntitledResumeTitle, toResumeSummary } from '@/domain/resume-record'
import { type ResumeRecord } from '@/domain/resume-schema'
import { type RepositoryHealth, type ResumeRepository } from '@/store/resume-repository'

export interface ResumeDashboardPageProps {
  repository: ResumeRepository
  onDownloadFile?: (filename: string, content: string) => void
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
    if (creating || loading) return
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
    const filename = exportResumeRecordBackup(record, onDownloadFile)
    addToast({
      title: '已导出 JSON 备份',
      description: filename,
      color: 'success',
    })
  }

  const handleConfirmDelete = async (record: ResumeRecord) => {
    try {
      await repository.remove(record.id)
      await refreshRecords()
      setDeletingRecord(null)
      addToast({
        title: '已删除简历',
        description: record.title,
        color: 'success',
      })
    } catch {
      addToast({
        title: '删除简历失败',
        description: '请稍后重试',
        color: 'danger',
      })
      throw new Error('delete-failed')
    }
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
            isDisabled={loading}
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
