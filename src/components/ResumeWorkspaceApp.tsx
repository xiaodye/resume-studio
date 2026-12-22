import { type ChipProps, Chip } from '@heroui/react'
import { useSelector } from '@tanstack/react-store'
import { AlertTriangle, CheckCircle2, FileText, LoaderCircle } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { EditorSidebar } from '@/components/EditorSidebar'
import { LinkEditModal } from '@/components/LinkEditModal'
import { ResumePaper } from '@/components/ResumePaper'
import { EditorProvider, useEditorUiState } from '@/editor/EditorContext'
import { type StorageAdapter } from '@/store/storage'
import {
  type SaveStatusKind,
  createWorkspaceController,
  getActiveSnapshot,
  getBulletUndoStatus,
} from '@/store/workspace-store'

export interface ResumeWorkspaceAppProps {
  storage?: StorageAdapter
  debounceMs?: number
  onOpenExternalUrl?: (url: string) => void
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
      className="fixed bottom-6 left-1/2 z-50 max-w-[min(520px,90vw)] -translate-x-1/2 rounded-lg bg-[#183e59] px-5 py-2.5 text-sm font-medium text-white shadow-lg"
    >
      {uiState.feedbackMessage}
    </div>
  )
}

export function ResumeWorkspaceApp({
  storage,
  debounceMs,
  onOpenExternalUrl,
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
  const canUndoExperience = useSelector(
    controller.store,
    (state) => state.experienceUndoStack.length > 0,
  )
  const bulletUndoStatus = useSelector(controller.store, getBulletUndoStatus)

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

  const activeSnapshot = getActiveSnapshot(workspace)
  const statusPresentation = STATUS_PRESENTATION[saveStatus.kind]

  return (
    <EditorProvider
      onUndoText={controller.undoText}
      onOpenExternalUrl={onOpenExternalUrl}
    >
      <div className="min-h-screen bg-[#e9eef2] text-[#192c3c]">
        <header className="sticky top-0 z-20 flex min-h-[72px] items-center justify-between gap-4 border-b border-[#d9e2e9] bg-white px-6 py-3">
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

          <div className="flex items-center gap-3">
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
          </div>
        </header>

        <div className="grid min-h-[calc(100vh-72px)] grid-cols-1 lg:grid-cols-[286px_minmax(0,1fr)]">
          <EditorSidebar
            document={activeSnapshot.document}
            selection={selection}
            canUndoText={canUndoText}
            canUndoEducation={canUndoEducation}
            canUndoExperience={canUndoExperience}
            bulletUndoStatus={bulletUndoStatus}
            onUndoText={controller.undoText}
            onSelectEducation={controller.selectEducation}
            onAddEducation={controller.addEducationEntry}
            onDeleteEducation={controller.deleteSelectedEducation}
            onRestoreEducation={controller.restoreDeletedEducation}
            onSelectExperience={controller.selectExperience}
            onAddInternship={controller.addInternshipEntry}
            onDeleteInternship={controller.deleteSelectedInternship}
            onAddPersonal={controller.addPersonalEntry}
            onDeletePersonal={controller.deleteSelectedPersonal}
            onAddSubProject={controller.addSubProject}
            onDeleteSubProject={controller.deleteSelectedSubProject}
            onRestoreExperience={controller.restoreDeletedExperience}
            onAddBullet={controller.addBullet}
            onDeleteBullet={controller.deleteSelectedBullet}
            onRestoreBullet={controller.restoreDeletedBullet}
          />

          <main className="min-w-0 px-5 py-6">
            <div className="mx-auto flex w-full justify-center overflow-x-auto pb-8">
              <ResumePaper
                document={activeSnapshot.document}
                settings={activeSnapshot.settings}
                revision={revision}
                selection={selection}
                pendingFocus={pendingFocus}
                onMutateDocument={controller.mutateDocument}
                onSelectEducation={controller.selectEducation}
                onSelectExperience={controller.selectExperience}
                onSelectProject={controller.selectProject}
                onSelectSkillsSection={controller.selectSkillsSection}
                onSelectBullet={controller.selectBullet}
                onClearPendingFocus={controller.clearPendingFocus}
              />
            </div>
            <p className="mx-auto mt-2 max-w-[900px] text-center text-xs text-[#667887]">
              示例内容仅供结构参考，点击纸面任意字段即可直接修改，修改将在停止输入后自动暂存至本机。
            </p>
          </main>
        </div>

        <LinkEditModal />
        <EditorFeedbackToast />
      </div>
    </EditorProvider>
  )
}
