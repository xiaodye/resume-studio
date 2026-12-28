import { Link } from '@tanstack/react-router'
import { AlertTriangle, ChevronRight, FileText, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import { formatBackupUpdatedAt } from '@/backup/json-backup'
import { UI_ICON_CLASS, UI_ICON_STROKE } from '@/components/sidebar/ui-classes'
import { toResumeSummary } from '@/domain/resume-record'
import { type ResumeRecord } from '@/domain/resume-schema'
import { type RepositoryHealth, type ResumeRepository } from '@/store/resume-repository'

export interface ResumeDashboardPageProps {
  repository: ResumeRepository
}

export function ResumeDashboardPage({ repository }: ResumeDashboardPageProps) {
  const [records, setRecords] = useState<ResumeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [health, setHealth] = useState<RepositoryHealth>(() => repository.getHealth())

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

  return (
    <div className="min-h-screen bg-[var(--ui-bg)] text-[var(--ui-ink)]">
      <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-2 sm:px-6">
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
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-lg font-medium text-[var(--ui-ink)]">我的简历</h2>
            <p className="m-0 mt-1 text-xs text-[var(--ui-ink-muted)]">
              全部简历仅保存在当前浏览器本地，按最近修改时间排序
            </p>
          </div>
          {!loading ? (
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
          <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-6 py-14 text-center">
            <p className="m-0 text-sm font-medium text-[var(--ui-ink)]">暂无简历</p>
            <p className="m-0 mt-1.5 text-xs text-[var(--ui-ink-muted)]">本地简历列表为空</p>
          </div>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {records.map((record) => {
              const summary = toResumeSummary(record)
              return (
                <li key={record.id}>
                  <Link
                    to="/editor/$resumeId"
                    params={{ resumeId: record.id }}
                    className="group flex items-center justify-between gap-4 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-3.5 text-left no-underline transition-colors duration-150 hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-subtle)]"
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

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-xs text-[var(--ui-ink-muted)] tabular-nums">
                        {formatBackupUpdatedAt(summary.updatedAt)}
                      </span>
                      <ChevronRight
                        className={`${UI_ICON_CLASS} transition-transform duration-150 group-hover:translate-x-0.5`}
                        strokeWidth={UI_ICON_STROKE}
                      />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </div>
  )
}
