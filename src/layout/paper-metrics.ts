export type ZoomMode = 'fit' | '1' | '1.25'

export function isZoomMode(value: string | null): value is ZoomMode {
  return value === 'fit' || value === '1' || value === '1.25'
}

export interface PaperLayoutInput {
  paperWidth: number
  paperHeight: number
  stageWidth: number
  marginY: number
  zoomMode: ZoomMode
}

export interface PaperLayoutMetrics {
  scale: number
  wrapperWidth: number
  wrapperHeight: number
  overflow: boolean
  pageCount: number
  statusText: string
}

const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297
export const FALLBACK_A4_WIDTH_PX = 794
const FALLBACK_A4_HEIGHT_PX = 1123
const MIN_FIT_SCALE = 0.2
const OVERFLOW_TOLERANCE_PX = 2

export function formatPageRuleCss(marginX: number, marginY: number): string {
  return `@page { size: A4; margin: ${marginY}mm ${marginX}mm; }`
}

export function calculatePaperLayout(input: PaperLayoutInput): PaperLayoutMetrics {
  const paperWidth = input.paperWidth > 0 ? input.paperWidth : FALLBACK_A4_WIDTH_PX
  const paperHeight = input.paperHeight > 0 ? input.paperHeight : FALLBACK_A4_HEIGHT_PX
  const stageWidth = input.stageWidth > 0 ? input.stageWidth : paperWidth + 20

  const scale =
    input.zoomMode === 'fit'
      ? Math.min(1, Math.max(MIN_FIT_SCALE, (stageWidth - 10) / paperWidth))
      : Number(input.zoomMode)

  const mmPx = paperWidth / A4_WIDTH_MM
  const contentHeight = paperHeight - input.marginY * 2 * mmPx
  const printablePageHeight = Math.max(1, (A4_HEIGHT_MM - input.marginY * 2) * mmPx)
  const overflow = contentHeight > printablePageHeight + OVERFLOW_TOLERANCE_PX
  const pageCount = Math.max(
    1,
    Math.ceil((contentHeight - OVERFLOW_TOLERANCE_PX) / printablePageHeight),
  )

  return {
    scale,
    wrapperWidth: paperWidth * scale,
    wrapperHeight: paperHeight * scale,
    overflow,
    pageCount,
    statusText: overflow
      ? `内容超过一页 · 预计至少 ${pageCount} 页，打印导出时自动分页`
      : 'A4 · 当前内容适合 1 页',
  }
}
