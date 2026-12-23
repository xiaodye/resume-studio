import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { type LayoutSettings, type ResumeDocument } from '@/domain/resume-schema'
import {
  type PaperLayoutMetrics,
  type ZoomMode,
  calculatePaperLayout,
  formatPageRuleCss,
} from '@/layout/paper-metrics'

function measurePaperLayout(
  paperEl: HTMLElement | null,
  stageEl: HTMLElement | null,
  marginY: number,
  zoomMode: ZoomMode,
): PaperLayoutMetrics {
  return calculatePaperLayout({
    paperWidth: paperEl?.offsetWidth ?? 0,
    paperHeight: paperEl?.scrollHeight ?? 0,
    stageWidth: stageEl?.clientWidth ?? 0,
    marginY,
    zoomMode,
  })
}

function applyPaperMetrics(prev: PaperLayoutMetrics, next: PaperLayoutMetrics): PaperLayoutMetrics {
  return prev.scale === next.scale &&
    prev.wrapperWidth === next.wrapperWidth &&
    prev.wrapperHeight === next.wrapperHeight &&
    prev.overflow === next.overflow &&
    prev.pageCount === next.pageCount
    ? prev
    : next
}

export function usePaperLayout(resumeDoc: ResumeDocument, settings: LayoutSettings) {
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit')
  const [paperEl, setPaperEl] = useState<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  const [paperMetrics, setPaperMetrics] = useState<PaperLayoutMetrics>(() =>
    calculatePaperLayout({
      paperWidth: 0,
      paperHeight: 0,
      stageWidth: 0,
      marginY: settings.marginY,
      zoomMode: 'fit',
    }),
  )

  const onLayoutRecompute = useEffectEvent(() => {
    const next = measurePaperLayout(paperEl, stageRef.current, settings.marginY, zoomMode)
    setPaperMetrics((prev) => applyPaperMetrics(prev, next))
  })

  // Mount-scoped @page style element lifecycle + reactive text update
  useEffect(() => {
    let styleEl = document.getElementById('page-rule') as HTMLStyleElement | null
    let created = false
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = 'page-rule'
      document.head.appendChild(styleEl)
      created = true
    }
    return () => {
      if (created) {
        styleEl.remove()
      }
    }
  }, [])

  useEffect(() => {
    const styleEl = document.getElementById('page-rule') as HTMLStyleElement | null
    if (styleEl) {
      styleEl.textContent = formatPageRuleCss(settings.marginX, settings.marginY)
    }
  }, [settings.marginX, settings.marginY])

  // Paper-scoped ResizeObserver and window resize listener (no churn on edits)
  useEffect(() => {
    const handleResize = () => onLayoutRecompute()
    window.addEventListener('resize', handleResize)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => onLayoutRecompute())
      if (stageRef.current) observer.observe(stageRef.current)
      if (paperEl) observer.observe(paperEl)
    }

    return () => {
      window.removeEventListener('resize', handleResize)
      observer?.disconnect()
    }
  }, [paperEl])

  // Lightweight recomputation whenever paper element, document content, layout settings, or zoom changes
  useEffect(() => {
    void resumeDoc
    void settings
    const next = measurePaperLayout(paperEl, stageRef.current, settings.marginY, zoomMode)
    setPaperMetrics((prev) => applyPaperMetrics(prev, next))
  }, [paperEl, resumeDoc, settings, zoomMode])

  return {
    zoomMode,
    setZoomMode,
    paperMetrics,
    stageRef,
    handlePaperElementChange: setPaperEl,
  }
}
