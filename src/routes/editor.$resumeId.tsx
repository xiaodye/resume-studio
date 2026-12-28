import { Button } from '@heroui/react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, FileX2, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ResumeWorkspaceApp } from '@/components/ResumeWorkspaceApp'
import {
  PRIMARY_BTN_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { type ResumeRecord } from '@/domain/resume-schema'
import { getDefaultBrowserResumeRepository } from '@/store/resume-repository'

export const Route = createFileRoute('/editor/$resumeId')({
  ssr: false,
  component: EditorRouteComponent,
})

type EditorLoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'ready'; record: ResumeRecord }

function EditorRouteComponent() {
  const { resumeId } = Route.useParams()
  return <EditorRouteLoader key={resumeId} resumeId={resumeId} />
}

function EditorRouteLoader({ resumeId }: { resumeId: string }) {
  const navigate = useNavigate()
  const { repository, debounceMs, now, onOpenExternalUrl, encodeImage, onPrint, onDownloadFile } =
    Route.useRouteContext()
  const activeRepository = repository ?? getDefaultBrowserResumeRepository()

  const [loadState, setLoadState] = useState<EditorLoadState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        await activeRepository.initialize()
        const found = await activeRepository.get(resumeId)
        if (!active) return
        if (!found) {
          setLoadState({ status: 'not-found' })
          return
        }
        setLoadState({ status: 'ready', record: found })
      } catch {
        if (!active) return
        setLoadState({ status: 'not-found' })
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [activeRepository, resumeId])

  const handleNavigateBack = () => {
    void navigate({ to: '/' })
  }

  const handleNavigateToResume = (targetResumeId: string) => {
    void navigate({ to: '/editor/$resumeId', params: { resumeId: targetResumeId } })
  }

  if (loadState.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-[var(--ui-bg)] text-sm text-[var(--ui-ink-muted)]">
        <LoaderCircle className="size-4 animate-spin" strokeWidth={UI_ICON_STROKE} />
        <span>正在加载简历...</span>
      </div>
    )
  }

  if (loadState.status === 'not-found') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--ui-bg)] px-4">
        <div className="w-full max-w-md rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 text-center">
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-[var(--ui-surface-subtle)] text-[var(--ui-ink-muted)]">
            <FileX2 className="size-5" strokeWidth={UI_ICON_STROKE} />
          </div>
          <h1 className="m-0 text-base font-medium text-[var(--ui-ink)]">未找到该简历</h1>
          <p className="m-0 mt-2 text-xs leading-relaxed text-[var(--ui-ink-secondary)]">
            该简历可能已被删除，或访问的链接已失效。你可以返回管理页选择其他简历或新建一份简历。
          </p>
          <div className="mt-5 flex justify-center">
            <Button
              size="sm"
              className={`${PRIMARY_BTN_CLASS} px-4`}
              startContent={
                <ArrowLeft className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
              }
              onPress={handleNavigateBack}
            >
              返回管理页
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <ResumeWorkspaceApp
      key={loadState.record.id}
      record={loadState.record}
      repository={activeRepository}
      debounceMs={debounceMs}
      now={now}
      onNavigateBack={handleNavigateBack}
      onNavigateToResume={handleNavigateToResume}
      onOpenExternalUrl={onOpenExternalUrl}
      encodeImage={encodeImage}
      onPrint={onPrint}
      onDownloadFile={onDownloadFile}
    />
  )
}
