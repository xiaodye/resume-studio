import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { ResumePaper } from '@/components/ResumePaper'
import { type ResumeRecord } from '@/domain/resume-schema'
import { FALLBACK_A4_WIDTH_PX } from '@/layout/paper-metrics'

export interface ResumeThumbnailPreviewProps {
  record: ResumeRecord
}

export function ResumeThumbnailPreview({ record }: ResumeThumbnailPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const paperElRef = useRef<HTMLElement | null>(null)
  const [scale, setScale] = useState(0.32)

  const recomputeScale = useEffectEvent(() => {
    const containerWidth = containerRef.current?.clientWidth ?? 0
    if (containerWidth <= 0) return
    const paperWidth = paperElRef.current?.offsetWidth || FALLBACK_A4_WIDTH_PX
    const nextScale = containerWidth / paperWidth
    setScale((prev) => (Math.abs(prev - nextScale) < 0.001 ? prev : nextScale))
  })

  useEffect(() => {
    recomputeScale()
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => recomputeScale())
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative aspect-[210/297] w-full min-w-0 overflow-hidden bg-white select-none"
    >
      <div className="pointer-events-none absolute top-0 left-0">
        <ResumePaper
          document={record.document}
          settings={record.settings}
          readOnly
          scale={scale}
          onPaperElementChange={(node) => {
            paperElRef.current = node
          }}
        />
      </div>
    </div>
  )
}
