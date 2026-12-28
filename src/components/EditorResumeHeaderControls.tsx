import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  addToast,
} from '@heroui/react'
import { Check, ChevronsUpDown, Pencil } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import { formatBackupUpdatedAt } from '@/backup/json-backup'
import { CONTROL_BTN_CLASS, UI_ICON_CLASS, UI_ICON_STROKE } from '@/components/sidebar/ui-classes'
import { normalizeResumeTitle, toResumeSummary } from '@/domain/resume-record'
import { type ResumeSummary } from '@/domain/resume-schema'
import { type ResumeRepository } from '@/store/resume-repository'

export interface EditorResumeHeaderControlsProps {
  currentResumeId: string
  title: string
  repository: ResumeRepository
  onRenameTitle: (
    nextTitle: string,
  ) => Promise<{ ok: true; title: string; changed: boolean } | { ok: false; error: string }>
  onSwitchResume: (targetId: string) => Promise<void>
}

export function EditorResumeHeaderControls({
  currentResumeId,
  title,
  repository,
  onRenameTitle,
  onSwitchResume,
}: EditorResumeHeaderControlsProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState(title)
  const [summaries, setSummaries] = useState<ResumeSummary[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)
  const skipBlurCommitRef = useRef(false)

  const refreshSummaries = async () => {
    try {
      const records = await repository.list()
      setSummaries(records.map(toResumeSummary))
    } catch {
      // Keep previous list on transient failure
    }
  }

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const records = await repository.list()
        if (!active) return
        setSummaries(records.map(toResumeSummary))
      } catch {
        // Ignore transient list errors on initial mount
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [repository, currentResumeId, title])

  const startEditingTitle = () => {
    skipBlurCommitRef.current = false
    setDraftTitle(title)
    setIsEditingTitle(true)
    setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 0)
  }

  const cancelEditingTitle = () => {
    skipBlurCommitRef.current = true
    setDraftTitle(title)
    setIsEditingTitle(false)
  }

  const commitEditingTitle = async () => {
    const normalized = normalizeResumeTitle(draftTitle)
    setIsEditingTitle(false)

    if (!normalized) {
      setDraftTitle(title)
      addToast({
        title: '简历标题不能为空',
        description: '已恢复原标题',
        color: 'warning',
      })
      return
    }

    if (normalized === title) {
      return
    }

    const result = await onRenameTitle(normalized)
    if (!result.ok) {
      setDraftTitle(title)
      addToast({
        title: result.error,
        description: '已恢复原标题',
        color: 'warning',
      })
      return
    }

    if (result.changed) {
      await refreshSummaries()
      addToast({
        title: '已重命名简历',
        description: result.title,
        color: 'success',
      })
    }
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      cancelEditingTitle()
      return
    }
    if (event.key !== 'Enter') return
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    event.preventDefault()
    skipBlurCommitRef.current = true
    void commitEditingTitle()
  }

  const handleInputBlur = () => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false
      return
    }
    void commitEditingTitle()
  }

  const handleSwitcherOpenChange = (open: boolean) => {
    if (open) {
      void refreshSummaries()
    }
  }

  const switcherItems: ResumeSummary[] =
    summaries.length > 0
      ? summaries
      : [
          {
            id: currentResumeId,
            title,
            target: '',
            createdAt: '',
            updatedAt: '',
          },
        ]

  return (
    <div className="flex min-w-0 items-center gap-1">
      {isEditingTitle ? (
        <input
          ref={inputRef}
          type="text"
          aria-label="简历标题"
          value={draftTitle}
          onChange={(event) => setDraftTitle(event.target.value)}
          onKeyDown={handleInputKeyDown}
          onBlur={handleInputBlur}
          className="h-8 w-40 rounded-md border border-[var(--ui-accent)] bg-[var(--ui-surface)] px-2 text-sm font-medium text-[var(--ui-ink)] outline-none sm:w-56"
        />
      ) : (
        <button
          type="button"
          aria-label={`编辑简历标题：${title}`}
          title="点击重命名简历"
          onClick={startEditingTitle}
          className="group inline-flex h-8 max-w-[180px] min-w-0 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2 text-left text-sm font-medium text-[var(--ui-ink)] transition-colors duration-150 hover:border-[var(--ui-border)] hover:bg-[var(--ui-surface-subtle)] focus-visible:border-[var(--ui-accent)] focus-visible:outline-none sm:max-w-[260px]"
        >
          <span className="truncate">{title}</span>
          <Pencil
            aria-hidden="true"
            className="size-3.5 shrink-0 text-[var(--ui-ink-muted)] opacity-60 transition-opacity duration-150 group-hover:opacity-100"
            strokeWidth={UI_ICON_STROKE}
          />
        </button>
      )}

      <Dropdown classNames={{ content: 'no-print' }} onOpenChange={handleSwitcherOpenChange}>
        <DropdownTrigger>
          <Button
            isIconOnly
            size="sm"
            variant="bordered"
            className={`${CONTROL_BTN_CLASS} size-8 min-w-8 px-0`}
            aria-label="切换简历"
          >
            <ChevronsUpDown className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
          </Button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label="快捷切换简历"
          className="max-h-72 min-w-[240px] overflow-y-auto"
          onAction={(key) => {
            const targetId = String(key)
            if (targetId && targetId !== currentResumeId) {
              void onSwitchResume(targetId)
            }
          }}
        >
          {switcherItems.map((item) => {
            const isCurrent = item.id === currentResumeId
            return (
              <DropdownItem
                key={item.id}
                textValue={item.title}
                className={isCurrent ? 'bg-[var(--ui-accent-soft)]' : undefined}
                description={item.updatedAt ? formatBackupUpdatedAt(item.updatedAt) : undefined}
                endContent={
                  isCurrent ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ui-accent)]">
                      <Check className="size-3.5" strokeWidth={UI_ICON_STROKE} />
                      <span>当前</span>
                    </span>
                  ) : undefined
                }
              >
                <span className="block max-w-[180px] truncate text-xs font-medium text-[var(--ui-ink)]">
                  {item.title}
                </span>
              </DropdownItem>
            )
          })}
        </DropdownMenu>
      </Dropdown>
    </div>
  )
}
