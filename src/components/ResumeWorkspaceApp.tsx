import { type ChipProps, Chip } from '@heroui/react'
import { useSelector } from '@tanstack/react-store'
import { AlertTriangle, CheckCircle2, FileText, LoaderCircle } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { ResumePaper } from '@/components/ResumePaper'
import { type StorageAdapter } from '@/store/storage'
import {
  type SaveStatusKind,
  createWorkspaceController,
  getActiveSnapshot,
} from '@/store/workspace-store'

export interface ResumeWorkspaceAppProps {
  storage?: StorageAdapter
  debounceMs?: number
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

export function ResumeWorkspaceApp({ storage, debounceMs }: ResumeWorkspaceAppProps) {
  const [controller] = useState(() =>
    createWorkspaceController({
      storage,
      debounceMs,
    }),
  )

  const workspace = useSelector(controller.store, (state) => state.workspace)
  const revision = useSelector(controller.store, (state) => state.revision)
  const saveStatus = useSelector(controller.store, (state) => state.saveStatus)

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

      <main className="px-5 py-6">
        <div className="mx-auto flex w-full justify-center overflow-x-auto pb-8">
          <ResumePaper
            document={activeSnapshot.document}
            settings={activeSnapshot.settings}
            revision={revision}
            onMutateDocument={controller.mutateDocument}
          />
        </div>
        <p className="mx-auto mt-2 max-w-[900px] text-center text-xs text-[#667887]">
          示例内容仅供结构参考，点击纸面任意字段即可直接修改，修改将在停止输入后自动暂存至本机。
        </p>
      </main>
    </div>
  )
}
