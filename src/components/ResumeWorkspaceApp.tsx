import {
  type ChipProps,
  Button,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  addToast,
} from '@heroui/react'
import { useSelector } from '@tanstack/react-store'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  FileText,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react'
import {
  type ChangeEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  type WorkspaceBackupSummary,
  buildBackupFilename,
  parseWorkspaceBackupJson,
  readTextFile,
  serializeWorkspaceBackup,
  triggerJsonDownload,
} from '@/backup/json-backup'
import { CanvasToolbar } from '@/components/CanvasToolbar'
import { EditorSidebar } from '@/components/EditorSidebar'
import { ImportBackupModal } from '@/components/ImportBackupModal'
import { LinkEditModal } from '@/components/LinkEditModal'
import { LogoPickerModal } from '@/components/LogoPickerModal'
import { ResetTemplateModal } from '@/components/ResetTemplateModal'
import { ResumePaper } from '@/components/ResumePaper'
import { type WorkspaceStoreData } from '@/domain/resume-schema'
import {
  type ExperienceRef,
  buildLogoTargetOptions,
  toExperienceKey,
} from '@/domain/logo-targets'
import { EditorProvider, useEditorUiState } from '@/editor/EditorContext'
import { usePaperLayout } from '@/layout/use-paper-layout'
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
  onDownloadFile?: (filename: string, content: string) => void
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
  onDownloadFile,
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
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false)
  const [isResetModalOpen, setIsResetModalOpen] = useState(false)
  const [pendingImport, setPendingImport] = useState<{
    workspace: WorkspaceStoreData
    summary: WorkspaceBackupSummary
  } | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const { zoomMode, setZoomMode, paperMetrics, stageRef, handlePaperElementChange } =
    usePaperLayout(resumeDoc, settings)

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

  const handleExportJsonBackup = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    controller.flush()
    const currentWorkspace = controller.store.state.workspace
    const filename = buildBackupFilename(getActiveSnapshot(currentWorkspace).document)
    const content = serializeWorkspaceBackup(currentWorkspace)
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
  }, [controller, onDownloadFile])

  const handleImportFileChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    let rawText: string
    try {
      rawText = await readTextFile(file)
    } catch {
      addToast({
        title: '导入 JSON 备份失败',
        description: '无法读取所选文件，请重试。',
        color: 'danger',
      })
      return
    }

    const parsed = parseWorkspaceBackupJson(rawText)
    if (!parsed.ok) {
      addToast({
        title: '导入 JSON 备份失败',
        description: parsed.error,
        color: 'danger',
      })
      return
    }

    setPendingImport({ workspace: parsed.workspace, summary: parsed.summary })
  }, [])

  const handleConfirmImportBackup = useCallback(() => {
    if (!pendingImport) return
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    const { workspace: nextWorkspace, summary } = pendingImport
    controller.importWorkspace(nextWorkspace)
    setPendingImport(null)
    addToast({
      title: '已导入 JSON 备份',
      description: `已恢复「${summary.name}」的简历内容与排版设置。`,
      color: 'success',
    })
  }, [controller, pendingImport])

  const handleConfirmResetTemplate = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    controller.resetToDefaultTemplate()
    setIsResetModalOpen(false)
    addToast({
      title: '已还原原始模板',
      description: '简历内容已恢复为初始示例，当前排版设置已保留。',
      color: 'success',
    })
  }, [controller])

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
            <Button
              size="sm"
              variant="bordered"
              className="border-[#c6d2dc] bg-white font-semibold text-[#192c3c] lg:hidden"
              aria-expanded={mobileToolsOpen}
              aria-controls="editor-sidebar"
              startContent={
                mobileToolsOpen ? (
                  <PanelLeftClose className="size-3.5" />
                ) : (
                  <PanelLeftOpen className="size-3.5" />
                )
              }
              onPress={() => setMobileToolsOpen((open) => !open)}
            >
              {mobileToolsOpen ? '收起排版与编辑工具' : '展开排版与编辑工具'}
            </Button>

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

            <Dropdown classNames={{ content: 'no-print' }}>
              <DropdownTrigger>
                <Button
                  size="sm"
                  variant="bordered"
                  className="border-[#c6d2dc] bg-white font-semibold text-[#192c3c]"
                  startContent={<Database className="size-3.5" />}
                  endContent={<ChevronDown className="size-3.5" />}
                >
                  数据
                </Button>
              </DropdownTrigger>
              <DropdownMenu
                aria-label="数据管理"
                onAction={(key) => {
                  if (key === 'export') {
                    handleExportJsonBackup()
                  } else if (key === 'import') {
                    importInputRef.current?.click()
                  } else if (key === 'reset') {
                    setIsResetModalOpen(true)
                  }
                }}
              >
                <DropdownItem key="export" startContent={<Download className="size-4" />}>
                  导出 JSON 备份
                </DropdownItem>
                <DropdownItem key="import" startContent={<Upload className="size-4" />}>
                  导入 JSON 备份
                </DropdownItem>
                <DropdownItem
                  key="reset"
                  color="danger"
                  className="text-danger"
                  startContent={<RotateCcw className="size-4" />}
                >
                  还原原始模板
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>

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
              onZoomChange={setZoomMode}
            />

            <div ref={stageRef} id="stage" className="stage w-full overflow-x-auto pt-1.5 pb-8">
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
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="选择 JSON 备份文件"
          className="hidden"
          onChange={handleImportFileChange}
        />

        <ResetTemplateModal
          isOpen={isResetModalOpen}
          onClose={() => setIsResetModalOpen(false)}
          onConfirm={handleConfirmResetTemplate}
          onExportBackup={handleExportJsonBackup}
        />
        <ImportBackupModal
          summary={pendingImport?.summary ?? null}
          onClose={() => setPendingImport(null)}
          onConfirm={handleConfirmImportBackup}
          onExportBackup={handleExportJsonBackup}
        />
        <EditorFeedbackToast />
      </div>
    </EditorProvider>
  )
}
