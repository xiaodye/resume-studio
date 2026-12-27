import { Select, SelectItem } from '@heroui/react'

import { extractSingleKey } from '@/components/sidebar/select-utils'
import { SIDEBAR_SELECT_CLASS_NAMES } from '@/components/sidebar/ui-classes'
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
    <div
      className="canvas-toolbar no-print mx-auto mb-3 flex max-w-full flex-wrap items-center justify-between gap-3 text-xs text-[var(--ui-ink-secondary)]"
      style={{ width: `${Math.round(metrics.wrapperWidth)}px` }}
    >
      <span
        aria-live="polite"
        className={
          metrics.overflow
            ? 'page-status warning inline-flex items-center gap-2 font-medium text-[var(--ui-warning)] tabular-nums'
            : 'page-status inline-flex items-center gap-2 font-medium text-[var(--ui-success)] tabular-nums'
        }
      >
        <span
          aria-hidden="true"
          className={
            metrics.overflow
              ? 'size-1.5 shrink-0 rounded-full bg-[var(--ui-warning)]'
              : 'size-1.5 shrink-0 rounded-full bg-[var(--ui-success)]'
          }
        />
        {metrics.statusText}
      </span>

      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap text-[var(--ui-ink-muted)]">预览</span>
        <Select
          size="sm"
          variant="bordered"
          aria-label="预览缩放"
          className="w-28"
          classNames={SIDEBAR_SELECT_CLASS_NAMES}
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
