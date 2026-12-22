import { type ChipProps, Button, Chip } from '@heroui/react'
import { useSelector } from '@tanstack/react-store'
import { AlertTriangle, CheckCircle2, FileText, LoaderCircle, Printer } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CanvasToolbar } from '@/components/CanvasToolbar'
import { EditorSidebar } from '@/components/EditorSidebar'
import { LinkEditModal } from '@/components/LinkEditModal'
import { LogoPickerModal } from '@/components/LogoPickerModal'
import { ResumePaper } from '@/components/ResumePaper'
import {
  type ExperienceRef,
  buildLogoTargetOptions,
  toExperienceKey,
} from '@/domain/logo-targets'
import { EditorProvider, useEditorUiState } from '@/editor/EditorContext'
import {
  type PaperLayoutMetrics,
  type ZoomMode,
  calculatePaperLayout,
  formatPageRuleCss,
} from '@/layout/paper-metrics'
import { type ImageEncoder } from '@/media/image-processor'
import { type StorageAdapter } from '@/store/storage'
import {
  type SaveStatusKind,
  canRestoreTopExperience,
  createWorkspaceController,
  getActiveSnapshot,
  getBulletUndoStatus,
} from '@/store/workspace-store'

export interface ResumeWorkspaceAppProps {
  storage?: StorageAdapter
  debounceMs?: number
  onOpenExternalUrl?: (url: string) => void
  encodeImage?: ImageEncoder
  onPrint?: () => void
}

const STATUS_PRESENTATION: Record<
  SaveStatusKind,
  { color: ChipProps['color']; renderIcon: () => ReactNode }
> = {
  idle: { color: 'default', renderIcon: () => <CheckCircle2 className="size-3.5" /> },
  saving: {
    color: 'primary',
    renderIcon: () => <LoaderCircle className="size-3.5 animate-spin" />,
  },
  saved: { color: 'success', renderIcon: () => <CheckCircle2 className="size-3.5" /> },
  degraded: { color: 'warning', renderIcon: () => <AlertTriangle className="size-3.5" /> },
}

function EditorFeedbackToast() {
  const uiState = useEditorUiState()
  if (!uiState?.feedbackMessage) return null

  return (
    <div
      role="alert"
      aria-live="polite"
      className="no-print fixed bottom-6 left-1/2 z-50 max-w-[min(520px,90vw)] -translate-x-1/2 rounded-lg bg-[#183e59] px-5 py-2.5 text-sm font-medium text-white shadow-lg"
    >
      {uiState.feedbackMessage}
    </div>
  )
}

export function ResumeWorkspaceApp({
  storage,
  debounceMs,
  onOpenExternalUrl,
  encodeImage,
  onPrint,
}: ResumeWorkspaceAppProps) {
  const [controller] = useState(() =>
    createWorkspaceController({
      storage,
      debounceMs,
    }),
  )

  const workspace = useSelector(controller.store, (state) => state.workspace)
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

  const activeSnapshot = getActiveSnapshot(workspace)
  const { document: resumeDoc, settings } = activeSnapshot

  const logoTargets = useMemo(() => buildLogoTargetOptions(resumeDoc), [resumeDoc])

  const [selectedLogoTargetKey, setSelectedLogoTargetKey] = useState<string | null>(
    () => logoTargets[0]?.compositeKey ?? null,
  )
  const [logoModalTarget, setLogoModalTarget] = useState<ExperienceRef | null>(null)
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit')
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const paperElRef = useRef<HTMLElement | null>(null)

  const [paperMetrics, setPaperMetrics] = useState<PaperLayoutMetrics>(() =>
    calculatePaperLayout({
      paperWidth: 0,
      paperHeight: 0,
      stageWidth: 0,
      marginY: settings.marginY,
      zoomMode: 'fit',
    }),
  )

  const recomputePaperLayout = useCallback(() => {
    const paperEl = paperElRef.current
    const stageEl = stageRef.current
    const next = calculatePaperLayout({
      paperWidth: paperEl?.offsetWidth ?? 0,
      paperHeight: paperEl?.scrollHeight ?? 0,
      stageWidth: stageEl?.clientWidth ?? 0,
      marginY: settings.marginY,
      zoomMode,
    })
    setPaperMetrics((prev) =>
      prev.scale === next.scale &&
      prev.wrapperWidth === next.wrapperWidth &&
      prev.wrapperHeight === next.wrapperHeight &&
      prev.overflow === next.overflow &&
      prev.pageCount === next.pageCount
        ? prev
        : next,
    )
  }, [settings.marginY, zoomMode])

  // Sync dynamic @page rule into document.head
  useEffect(() => {
    const cssText = formatPageRuleCss(settings.marginX, settings.marginY)
    let styleEl = document.getElementById('page-rule') as HTMLStyleElement | null
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = 'page-rule'
      document.head.appendChild(styleEl)
    }
    styleEl.textContent = cssText
  }, [settings.marginX, settings.marginY])

  // Observe paper & stage dimensions and recompute pagination + zoom
  useEffect(() => {
    recomputePaperLayout()

    const handleResize = () => recomputePaperLayout()
    window.addEventListener('resize', handleResize)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recomputePaperLayout())
      if (stageRef.current) observer.observe(stageRef.current)
      if (paperElRef.current) observer.observe(paperElRef.current)
    }

    return () => {
      window.removeEventListener('resize', handleResize)
      observer?.disconnect()
    }
  }, [recomputePaperLayout, resumeDoc, settings])

  const effectiveLogoTargetKey =
    logoTargets.find((opt) => opt.compositeKey === selectedLogoTargetKey)?.compositeKey ??
    logoTargets[0]?.compositeKey ??
    null

  const activeModalLogoOption = logoModalTarget
    ? (logoTargets.find(
        (opt) =>
          opt.section === logoModalTarget.section && opt.entryId === logoModalTarget.entryId,
      ) ?? null)
    : null

  const handleOpenLogoPicker = (target: ExperienceRef) => {
    setSelectedLogoTargetKey(toExperienceKey(target))
    setLogoModalTarget(target)
  }

  const handlePrintPdf = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    controller.flush()
    if (onPrint) {
      onPrint()
    } else if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print()
    }
  }, [controller, onPrint])

  useEffect(() => {
    const handlePageHide = () => {
      controller.flush()
    }

    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      controller.dispose()
    }
  }, [controller])

  const statusPresentation = STATUS_PRESENTATION[saveStatus.kind]

  return (
    <EditorProvider
      onUndoText={controller.undoText}
      onOpenExternalUrl={onOpenExternalUrl}
    >
      <div className="workbench-shell min-h-screen bg-[#e9eef2] text-[#192c3c]">
        <header className="workbench-topbar no-print sticky top-0 z-20 flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-[#d9e2e9] bg-white px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-lg bg-[#183e59] text-white shadow-xs">
              <FileText className="size-5" />
            </div>
            <div>
              <h1 className="m-0 text-lg leading-tight font-bold text-[#192c3c]">
                简历工坊 · Resume Studio
              </h1>
              <p className="m-0 mt-0.5 text-xs text-[#667787]">
                所见即所得 A4 简历工作台 · 点击纸面任意文字即可直接编辑
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Chip
              size="sm"
              variant="flat"
              color={statusPresentation.color}
              startContent={statusPresentation.renderIcon()}
              role="status"
              aria-live="polite"
            >
              {saveStatus.message}
            </Chip>

            <Button
              size="sm"
              className="bg-[#183e59] font-semibold text-white"
              startContent={<Printer className="size-4" />}
              onPress={handlePrintPdf}
            >
              导出 PDF / 打印
            </Button>
          </div>
        </header>

        <div className="workbench-grid grid min-h-[calc(100vh-72px)] grid-cols-1 lg:grid-cols-[286px_minmax(0,1fr)]">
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

          <main className="stage-area min-w-0 px-5 py-5">
            <CanvasToolbar
              metrics={paperMetrics}
              zoomMode={zoomMode}
              mobileToolsOpen={mobileToolsOpen}
              onZoomChange={setZoomMode}
              onToggleMobileTools={() => setMobileToolsOpen((open) => !open)}
            />

            <div ref={stageRef} id="stage" className="stage w-full overflow-x-auto pb-8">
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
                  onPaperElementChange={(el) => {
                    paperElRef.current = el
                  }}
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

            <p className="edit-help no-print mx-auto mt-2 max-w-[900px] text-center text-xs text-[#667887]">
              示例内容仅供结构参考，点击纸面任意字段即可直接修改；辅助选中线与空照片占位框不会出现在打印 PDF 中。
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
