import { Select, SelectItem } from '@heroui/react'

import { extractSingleKey } from '@/components/sidebar/select-utils'
import { type PaperLayoutMetrics, type ZoomMode, isZoomMode } from '@/layout/paper-metrics'

export interface CanvasToolbarProps {
  metrics: PaperLayoutMetrics
  zoomMode: ZoomMode
  onZoomChange: (mode: ZoomMode) => void
}

const ZOOM_OPTIONS: ReadonlyArray<{ key: ZoomMode; label: string }> = [
  { key: 'fit', label: '适应屏幕' },
  { key: '1', label: '100%' },
  { key: '1.25', label: '125%' },
]

export function CanvasToolbar({ metrics, zoomMode, onZoomChange }: CanvasToolbarProps) {
  return (
    <div className="canvas-toolbar no-print mx-auto mb-3.5 flex max-w-[900px] flex-wrap items-center justify-between gap-3 text-xs text-[#5b6f7d]">
      <span
        aria-live="polite"
        className={
          metrics.overflow
            ? 'page-status warning font-medium text-[#a15a26]'
            : 'page-status font-medium text-[#356050]'
        }
      >
        {metrics.statusText}
      </span>

      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap text-[#5b6f7d]">预览</span>
        <Select
          size="sm"
          variant="bordered"
          aria-label="预览缩放"
          className="w-[116px]"
          disallowEmptySelection
          selectedKeys={new Set([zoomMode])}
          onSelectionChange={(keys) => {
            const next = extractSingleKey(keys)
            if (isZoomMode(next)) {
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
