import { Button, Select, SelectItem } from '@heroui/react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'

import { extractSingleKey } from '@/components/sidebar/select-utils'
import { type PaperLayoutMetrics, type ZoomMode } from '@/layout/paper-metrics'

export interface CanvasToolbarProps {
  metrics: PaperLayoutMetrics
  zoomMode: ZoomMode
  mobileToolsOpen: boolean
  onZoomChange: (mode: ZoomMode) => void
  onToggleMobileTools: () => void
}

const ZOOM_OPTIONS: ReadonlyArray<{ key: ZoomMode; label: string }> = [
  { key: 'fit', label: '适应屏幕' },
  { key: '1', label: '100%' },
  { key: '1.25', label: '125%' },
]

export function CanvasToolbar({
  metrics,
  zoomMode,
  mobileToolsOpen,
  onZoomChange,
  onToggleMobileTools,
}: CanvasToolbarProps) {
  return (
    <div className="canvas-toolbar no-print mx-auto mb-3.5 flex max-w-[900px] flex-wrap items-center justify-between gap-3 text-xs text-[#5b6f7d]">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="bordered"
          className="border-[#c6d2dc] bg-white font-semibold text-[#192c3c] lg:hidden"
          aria-expanded={mobileToolsOpen}
          startContent={
            mobileToolsOpen ? (
              <PanelLeftClose className="size-3.5" />
            ) : (
              <PanelLeftOpen className="size-3.5" />
            )
          }
          onPress={onToggleMobileTools}
        >
          {mobileToolsOpen ? '收起排版与编辑工具' : '展开排版与编辑工具'}
        </Button>

        <span
          className={
            metrics.overflow
              ? 'page-status warning font-medium text-[#a15a26]'
              : 'page-status font-medium text-[#356050]'
          }
        >
          {metrics.statusText}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap text-[#5b6f7d]">预览</span>
        <Select
          size="sm"
          variant="bordered"
          aria-label="预览缩放"
          className="w-[116px]"
          selectedKeys={new Set([zoomMode])}
          onSelectionChange={(keys) => {
            const next = extractSingleKey(keys)
            if (next === 'fit' || next === '1' || next === '1.25') {
              onZoomChange(next)
            }
          }}
        >
          {ZOOM_OPTIONS.map((opt) => (
            <SelectItem key={opt.key}>{opt.label}</SelectItem>
          ))}
        </Select>
      </div>
    </div>
  )
}
