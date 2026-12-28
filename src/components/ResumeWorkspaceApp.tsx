import { Button } from '@heroui/react'
import {
  AlertTriangle,
  ArrowLeft,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useSelector } from '@tanstack/react-store'

import { CanvasToolbar } from '@/components/CanvasToolbar'
import { EditorResumeHeaderControls } from '@/components/EditorResumeHeaderControls'
import { EditorSidebar } from '@/components/EditorSidebar'
import { LinkEditModal } from '@/components/LinkEditModal'
import { LogoPickerModal } from '@/components/LogoPickerModal'
import { ResumePaper } from '@/components/ResumePaper'
import {
  CONTROL_BTN_CLASS,
  PRIMARY_BTN_CLASS,
  UI_ICON_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { WorkspaceDataMenu } from '@/components/WorkspaceDataMenu'
import { type ExperienceRef, buildLogoTargetOptions, toExperienceKey } from '@/domain/logo-targets'
import { type ResumeRecord } from '@/domain/resume-schema'
import { EditorProvider, useEditorUiState } from '@/editor/EditorContext'
import { usePaperLayout } from '@/layout/use-paper-layout'
import { type ImageEncoder } from '@/media/image-processor'
import { type ResumeRepository } from '@/store/resume-repository'
import {
  type SaveStatusKind,
  canRestoreTopExperience,
  createWorkspaceController,
  getBulletUndoStatus,
} from '@/store/workspace-store'

export interface ResumeWorkspaceAppProps {
  record: ResumeRecord
  repository: ResumeRepository
  debounceMs?: number
  now?: () => string
  onNavigateBack?: () => void
  onNavigateToResume?: (resumeId: string) => void
  onOpenExternalUrl?: (url: string) => void
  encodeImage?: ImageEncoder
  onPrint?: () => void
  onDownloadFile?: (filename: string, content: string) => void
}

const STATUS_PRESENTATION: Record<
  SaveStatusKind,
  { textClass: string; renderIndicator: () => ReactNode }
> = {
  idle: {
    textClass: 'text-[var(--ui-ink-muted)]',
    renderIndicator: () => (
      <span
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-[var(--ui-ink-muted)]/60"
      />
    ),
  },
  saving: {
    textClass: 'text-[var(--ui-ink-secondary)]',
    renderIndicator: () => (
      <LoaderCircle
        aria-hidden="true"
        className="size-3.5 shrink-0 animate-spin text-[var(--ui-accent)]"
        strokeWidth={UI_ICON_STROKE}
      />
    ),
  },
  saved: {
    textClass: 'text-[var(--ui-ink-secondary)]',
    renderIndicator: () => (
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[var(--ui-success)]" />
    ),
  },
  degraded: {
    textClass: 'text-[var(--ui-warning)]',
    renderIndicator: () => (
      <AlertTriangle
        aria-hidden="true"
        className="size-3.5 shrink-0 text-[var(--ui-warning)]"
        strokeWidth={UI_ICON_STROKE}
      />
    ),
  },
}

function EditorFeedbackToast() {
  const uiState = useEditorUiState()
  if (!uiState?.feedbackMessage) return null

  return (
    <div
      role="alert"
      aria-live="polite"
      className="no-print fixed bottom-6 left-1/2 z-50 max-w-[min(520px,90vw)] -translate-x-1/2 rounded-lg bg-[var(--ui-ink)] px-4 py-2 text-xs font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
    >
      {uiState.feedbackMessage}
    </div>
  )
}

export function ResumeWorkspaceApp({
  record: initialRecord,
  repository,
  debounceMs,
  now,
  onNavigateBack,
  onNavigateToResume,
  onOpenExternalUrl,
  encodeImage,
  onPrint,
  onDownloadFile,
}: ResumeWorkspaceAppProps) {
  const [controller] = useState(() =>
    createWorkspaceController({
      record: initialRecord,
      repository,
      debounceMs,
      now,
    }),
  )

  const record = useSelector(controller.store, (state) => state.record)
  const revision = useSelector(controller.store, (state) => state.revision)
  const saveStatus = useSelector(controller.store, (state) => state.saveStatus)
  const selection = useSelector(controller.store, (state) => state.selection)
  const pendingFocus = useSelector(controller.store, (state) => state.pendingFocus)
  const canUndoText = useSelector(controller.store, (state) => state.textUndoStack.length > 0)
  const canUndoEducation = useSelector(
    controller.store,
    (state) => state.educationUndoStack.length > 0,
  )
  const canUndoExperience = useSelector(controller.store, canRestoreTopExperience)
  const bulletUndoStatus = useSelector(controller.store, getBulletUndoStatus)

  const { document: resumeDoc, settings } = record

  const logoTargets = buildLogoTargetOptions(resumeDoc)

  const [selectedLogoTargetKey, setSelectedLogoTargetKey] = useState<string | null>(
    () => logoTargets[0]?.compositeKey ?? null,
  )
  const [logoModalTarget, setLogoModalTarget] = useState<ExperienceRef | null>(null)
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false)

  const { zoomMode, setZoomMode, paperMetrics, stageRef, handlePaperElementChange } =
    usePaperLayout(resumeDoc, settings)

  const effectiveLogoTargetKey =
    logoTargets.find((opt) => opt.compositeKey === selectedLogoTargetKey)?.compositeKey ??
    logoTargets[0]?.compositeKey ??
    null

  const activeModalLogoOption = logoModalTarget
    ? (logoTargets.find(
        (opt) => opt.section === logoModalTarget.section && opt.entryId === logoModalTarget.entryId,
      ) ?? null)
    : null

  const handleOpenLogoPicker = (target: ExperienceRef) => {
    setSelectedLogoTargetKey(toExperienceKey(target))
    setLogoModalTarget(target)
  }

  const blurActiveElement = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }

  const handleWorkspaceReplaced = () => {
    setSelectedLogoTargetKey(null)
    setLogoModalTarget(null)
  }

  const handleBackToDashboard = async () => {
    blurActiveElement()
    await controller.flush()
    onNavigateBack?.()
  }

  const handleSwitchResume = async (targetId: string) => {
    blurActiveElement()
    await controller.flush()
    onNavigateToResume?.(targetId)
  }

  const handlePrintPdf = () => {
    blurActiveElement()
    void controller.flush()
    if (onPrint) {
      onPrint()
    } else if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print()
    }
  }

  useEffect(() => {
    const handlePageHide = () => {
      void controller.flush()
    }

    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      controller.dispose()
    }
  }, [controller])

  const statusPresentation = STATUS_PRESENTATION[saveStatus.kind]

  return (
    <EditorProvider onUndoText={controller.undoText} onOpenExternalUrl={onOpenExternalUrl}>
      <div className="workbench-shell min-h-screen bg-[var(--ui-bg)] text-[var(--ui-ink)]">
        <header className="workbench-topbar no-print sticky top-0 z-20 flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-2 sm:gap-x-4 sm:px-6 lg:flex-nowrap">
          <div className="order-1 flex min-w-0 items-center gap-2 sm:gap-3">
            {onNavigateBack ? (
              <Button
                size="sm"
                variant="bordered"
                className={`${CONTROL_BTN_CLASS} min-w-0 px-2.5`}
                aria-label="返回管理页"
                startContent={<ArrowLeft className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
                onPress={handleBackToDashboard}
              >
                <span className="hidden sm:inline">返回管理页</span>
              </Button>
            ) : null}

            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-md bg-[var(--ui-accent)] text-sm font-medium text-white select-none"
            >
              简
            </span>
            <EditorResumeHeaderControls
              currentResumeId={record.id}
              title={record.title}
              repository={repository}
              onRenameTitle={controller.renameTitle}
              onSwitchResume={handleSwitchResume}
            />
          </div>

          <div className="order-3 flex w-full items-center justify-between gap-3 border-t border-[var(--ui-border)] pt-2 lg:order-2 lg:ml-auto lg:w-auto lg:border-t-0 lg:pt-0 lg:pr-1">
            <Button
              size="sm"
              variant="bordered"
              className={`${CONTROL_BTN_CLASS} lg:hidden`}
              aria-expanded={mobileToolsOpen}
              aria-controls="editor-sidebar"
              startContent={
                mobileToolsOpen ? (
                  <PanelLeftClose className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
                ) : (
                  <PanelLeftOpen className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
                )
              }
              onPress={() => setMobileToolsOpen((open) => !open)}
            >
              {mobileToolsOpen ? '收起排版与编辑工具' : '展开排版与编辑工具'}
            </Button>

            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-2 text-xs ${statusPresentation.textClass}`}
            >
              {statusPresentation.renderIndicator()}
              <span className="truncate">{saveStatus.message}</span>
            </div>
          </div>

          <div className="order-2 flex items-center gap-2 lg:order-3">
            <span
              aria-hidden="true"
              className="mr-1 hidden h-4 w-px bg-[var(--ui-border)] lg:block"
            />
            <WorkspaceDataMenu
              controller={controller}
              onDownloadFile={onDownloadFile}
              onWorkspaceReplaced={handleWorkspaceReplaced}
              onBlurActiveElement={blurActiveElement}
            />

            <Button
              size="sm"
              className={`${PRIMARY_BTN_CLASS} px-2.5 sm:px-3`}
              startContent={
                <Printer className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
              }
              onPress={handlePrintPdf}
            >
              导出 PDF / 打印
            </Button>
          </div>
        </header>

        <div className="workbench-grid grid min-h-[calc(100vh-56px)] grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)]">
          <EditorSidebar
            document={resumeDoc}
            settings={settings}
            selection={selection}
            undoFlags={{
              canUndoText,
              canUndoEducation,
              canUndoExperience,
              bulletUndoStatus,
            }}
            logoTargets={logoTargets}
            selectedLogoTargetKey={effectiveLogoTargetKey}
            mobileToolsOpen={mobileToolsOpen}
            encodeImage={encodeImage}
            onSelectLogoTargetKey={setSelectedLogoTargetKey}
            onOpenLogoPicker={handleOpenLogoPicker}
            onPrintPdf={handlePrintPdf}
            controller={controller}
          />

          <main className="stage-area min-w-0 px-4 py-4 sm:px-6 sm:py-6">
            <CanvasToolbar metrics={paperMetrics} zoomMode={zoomMode} onZoomChange={setZoomMode} />

            <div ref={stageRef} id="stage" className="stage w-full overflow-x-auto pt-0 pb-8">
              <div
                id="paperWrap"
                className="paper-wrap relative mx-auto"
                style={{
                  width: `${paperMetrics.wrapperWidth}px`,
                  height: `${paperMetrics.wrapperHeight}px`,
                }}
              >
                <ResumePaper
                  document={resumeDoc}
                  settings={settings}
                  revision={revision}
                  selection={selection}
                  pendingFocus={pendingFocus}
                  scale={paperMetrics.scale}
                  onPaperElementChange={handlePaperElementChange}
                  onMutateDocument={controller.mutateDocument}
                  onSelectEducation={controller.selectEducation}
                  onSelectExperience={controller.selectExperience}
                  onSelectProject={controller.selectProject}
                  onSelectSkillsSection={controller.selectSkillsSection}
                  onSelectBullet={controller.selectBullet}
                  onOpenLogoPicker={handleOpenLogoPicker}
                  onClearPendingFocus={controller.clearPendingFocus}
                />
              </div>
            </div>

            <p className="edit-help no-print mx-auto mt-2 max-w-[794px] text-center text-xs text-[var(--ui-ink-muted)]">
              示例内容仅供结构参考，辅助选中线与空照片占位框不会出现在打印 PDF 中
            </p>
          </main>
        </div>

        <LinkEditModal />
        <LogoPickerModal
          isOpen={activeModalLogoOption !== null}
          targetLabel={activeModalLogoOption?.label ?? ''}
          currentLogo={activeModalLogoOption?.logo ?? null}
          encodeImage={encodeImage}
          onSelectLogo={(logo) => {
            if (activeModalLogoOption) {
              controller.setExperienceLogo(
                activeModalLogoOption.section,
                activeModalLogoOption.entryId,
                logo,
              )
            }
          }}
          onClose={() => setLogoModalTarget(null)}
        />
        <EditorFeedbackToast />
      </div>
    </EditorProvider>
  )
}
