import { useCallback, useEffect, useRef, useState } from 'react'

import { type LayoutSettings, type ResumeDocument } from '@/domain/resume-schema'
import {
  type PaperLayoutMetrics,
  type ZoomMode,
  calculatePaperLayout,
  formatPageRuleCss,
} from '@/layout/paper-metrics'

export function usePaperLayout(resumeDoc: ResumeDocument, settings: LayoutSettings) {
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit')
  const stageRef = useRef<HTMLDivElement | null>(null)
  const paperElRef = useRef<HTMLElement | null>(null)
  const observerRef = useRef<ResizeObserver | null>(null)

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

  const recomputeRef = useRef(recomputePaperLayout)
  recomputeRef.current = recomputePaperLayout

  const handlePaperElementChange = useCallback((el: HTMLElement | null) => {
    const prev = paperElRef.current
    if (prev === el) return
    if (prev && observerRef.current) {
      observerRef.current.unobserve(prev)
    }
    paperElRef.current = el
    if (el && observerRef.current) {
      observerRef.current.observe(el)
    }
    recomputeRef.current()
  }, [])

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

  // Mount-scoped ResizeObserver and window resize listener (no churn on edits)
  useEffect(() => {
    const handleResize = () => recomputeRef.current()
    window.addEventListener('resize', handleResize)

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recomputeRef.current())
      observerRef.current = observer
      if (stageRef.current) observer.observe(stageRef.current)
      if (paperElRef.current) observer.observe(paperElRef.current)
    }

    return () => {
      window.removeEventListener('resize', handleResize)
      observer?.disconnect()
      observerRef.current = null
    }
  }, [])

  // Lightweight recomputation whenever document content, layout settings, or zoom changes
  useEffect(() => {
    recomputePaperLayout()
  }, [recomputePaperLayout, resumeDoc, settings])

  return {
    zoomMode,
    setZoomMode,
    paperMetrics,
    stageRef,
    handlePaperElementChange,
  }
}
