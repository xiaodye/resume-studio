import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { calculatePaperLayout, formatPageRuleCss } from '@/layout/paper-metrics'
import { WORKSPACE_STORAGE_KEY } from '@/store/storage'
import { renderFullApp } from '@/test/render-app'

describe('Paper layout metrics and @page rule', () => {
  it('calculates 1-page fit vs multi-page overflow and zoom scaling accurately', () => {
    // Standard A4 at 96dpi ~ 794px x 1123px
    const singlePage = calculatePaperLayout({
      paperWidth: 794,
      paperHeight: 1120,
      stageWidth: 900,
      marginY: 6,
      zoomMode: 'fit',
    })
    expect(singlePage.overflow).toBe(false)
    expect(singlePage.pageCount).toBe(1)
    expect(singlePage.statusText).toBe('A4 · 当前内容适合 1 页')
    expect(singlePage.scale).toBe(1)

    // Narrow stage shrinks fit scale proportionally
    const narrowFit = calculatePaperLayout({
      paperWidth: 800,
      paperHeight: 1120,
      stageWidth: 410,
      marginY: 6,
      zoomMode: 'fit',
    })
    expect(narrowFit.scale).toBeCloseTo(0.5, 2)
    expect(narrowFit.wrapperWidth).toBeCloseTo(400, 1)
    expect(narrowFit.wrapperHeight).toBeCloseTo(560, 1)

    // Tall paper triggers overflow warning with estimated page count
    const multiPage = calculatePaperLayout({
      paperWidth: 794,
      paperHeight: 1600,
      stageWidth: 900,
      marginY: 6,
      zoomMode: '1.25',
    })
    expect(multiPage.overflow).toBe(true)
    expect(multiPage.pageCount).toBe(2)
    expect(multiPage.statusText).toContain('2 页')
    expect(multiPage.scale).toBe(1.25)

    expect(formatPageRuleCss(12, 8)).toBe('@page { size: A4; margin: 8mm 12mm; }')
  })
})

describe('ResumeWorkspaceApp - Slice 05 Layout Controls, Zoom, Pagination, and Print PDF', () => {
  it('updates paper CSS variables, live readouts, and dynamic @page rule when adjusting layout settings, and persists across reload', async () => {
    const { storage, unmount } = await renderFullApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })

    // Initial CSS vars and @page rule match defaults
    expect(paper.style.getPropertyValue('--body-size')).toBe('9.2pt')
    expect(paper.style.getPropertyValue('--margin-x')).toBe('9mm')
    expect(paper.style.getPropertyValue('--margin-y')).toBe('6mm')
    const pageRuleEl = document.getElementById('page-rule')
    expect(pageRuleEl).not.toBeNull()
    expect(pageRuleEl?.textContent).toContain('margin: 6mm 9mm')

    // Adjust font size slider (HeroUI Slider uses input[type="range"] or role="slider")
    const fontSizeSlider = screen.getByRole('slider', { name: /正文字号/ })
    fireEvent.change(fontSizeSlider, { target: { value: '10.5' } })

    const marginXSlider = screen.getByRole('slider', { name: /左右页边距/ })
    fireEvent.change(marginXSlider, { target: { value: '12' } })

    const marginYSlider = screen.getByRole('slider', { name: /上下页边距/ })
    fireEvent.change(marginYSlider, { target: { value: '10' } })

    // Adjust brand color & accent color pickers
    const brandColorInput = screen.getByLabelText(/标题 \/ 岗位主色/) as HTMLInputElement
    fireEvent.change(brandColorInput, { target: { value: '#1f4e79' } })

    const accentColorInput = screen.getByLabelText(/学校标签强调色/) as HTMLInputElement
    fireEvent.change(accentColorInput, { target: { value: '#b83227' } })

    expect(paper.style.getPropertyValue('--body-size')).toBe('10.5pt')
    expect(paper.style.getPropertyValue('--margin-x')).toBe('12mm')
    expect(paper.style.getPropertyValue('--margin-y')).toBe('10mm')
    expect(paper.style.getPropertyValue('--brand')).toBe('#1f4e79')
    expect(paper.style.getPropertyValue('--accent')).toBe('#b83227')
    expect(document.getElementById('page-rule')?.textContent).toContain('margin: 10mm 12mm')

    // Persist and verify reload restores all layout settings and @page rule
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderFullApp({ storage })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.style.getPropertyValue('--body-size')).toBe('10.5pt')
    expect(reloadedPaper.style.getPropertyValue('--margin-x')).toBe('12mm')
    expect(reloadedPaper.style.getPropertyValue('--margin-y')).toBe('10mm')
    expect(reloadedPaper.style.getPropertyValue('--brand')).toBe('#1f4e79')
    expect(reloadedPaper.style.getPropertyValue('--accent')).toBe('#b83227')
    expect(document.getElementById('page-rule')?.textContent).toContain('margin: 10mm 12mm')
  })

  it('switches preview zoom modes, displays pagination status, and toggles narrow-screen tools panel', async () => {
    const user = userEvent.setup()
    await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })

    // Pagination indicator is rendered in canvas toolbar
    expect(screen.getByText(/A4 · 当前内容适合 1 页|内容超过一页/)).toBeInTheDocument()

    // Switch zoom to 125%
    await user.click(screen.getByRole('button', { name: /预览缩放/ }))
    const listbox = await screen.findByRole('listbox')
    await user.click(within(listbox).getByRole('option', { name: '125%' }))
    expect(paper.style.transform).toBe('scale(1.25)')

    // Switch zoom to 100%
    await user.click(screen.getByRole('button', { name: /预览缩放/ }))
    const listbox2 = await screen.findByRole('listbox')
    await user.click(within(listbox2).getByRole('option', { name: '100%' }))
    expect(paper.style.transform).toBe('scale(1)')

    // Narrow-screen sidebar toggle button
    const mobileToggle = screen.getByRole('button', { name: /展开排版与编辑工具/ })
    expect(mobileToggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(mobileToggle)
    expect(screen.getByRole('button', { name: /收起排版与编辑工具/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('blurs active editable field, flushes latest edits to storage, and triggers native print from both topbar and sidebar', async () => {
    const user = userEvent.setup()
    const onPrint = vi.fn()
    const { storage } = await renderFullApp({ debounceMs: 5000, onPrint })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')
    nameEl.focus()
    nameEl.textContent = '打印落盘验证'
    fireEvent.input(nameEl)

    // Pending debounce has not written to storage yet
    expect(storage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull()

    // Topbar export PDF button blurs active field, flushes immediately, and calls print
    await user.click(screen.getByRole('button', { name: /导出 PDF \/ 打印/ }))
    expect(document.activeElement).not.toBe(nameEl)
    expect(storage.getItem(WORKSPACE_STORAGE_KEY)).toContain('打印落盘验证')
    expect(onPrint).toHaveBeenCalledTimes(1)

    // Sidebar print button also triggers print
    await user.click(screen.getByRole('button', { name: /打印 \/ 系统另存为 PDF/ }))
    expect(onPrint).toHaveBeenCalledTimes(2)
  })
})
