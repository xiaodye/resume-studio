import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { calculatePaperLayout, formatPageRuleCss } from '@/layout/paper-metrics'
import { renderEditorApp } from '@/test/render-app'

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
  it('updates all 5 sliders, both colors, live readouts, CSS variables, and dynamic @page rule, persists across reload, and cleans up @page on unmount', async () => {
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const sidebar = screen.getByRole('complementary', { name: '编辑工具栏' })

    // Initial CSS vars and @page rule match defaults
    expect(paper.style.getPropertyValue('--body-size')).toBe('9.2pt')
    expect(paper.style.getPropertyValue('--leading')).toBe('1.23')
    expect(paper.style.getPropertyValue('--para-gap')).toBe('1.3pt')
    expect(paper.style.getPropertyValue('--margin-x')).toBe('9mm')
    expect(paper.style.getPropertyValue('--margin-y')).toBe('6mm')
    const pageRuleEl = document.getElementById('page-rule')
    expect(pageRuleEl).not.toBeNull()
    expect(pageRuleEl?.textContent).toContain('margin: 6mm 9mm')

    // Adjust all 5 layout sliders
    fireEvent.change(screen.getByRole('slider', { name: /正文字号/ }), {
      target: { value: '10.5' },
    })
    fireEvent.change(screen.getByRole('slider', { name: /行距/ }), {
      target: { value: '1.45' },
    })
    fireEvent.change(screen.getByRole('slider', { name: /要点间距/ }), {
      target: { value: '3.6' },
    })
    fireEvent.change(screen.getByRole('slider', { name: /左右页边距/ }), {
      target: { value: '12' },
    })
    fireEvent.change(screen.getByRole('slider', { name: /上下页边距/ }), {
      target: { value: '10' },
    })

    // Adjust both color pickers
    fireEvent.change(screen.getByLabelText('标题 / 岗位主色'), {
      target: { value: '#1f4e79' },
    })
    fireEvent.change(screen.getByLabelText('学校标签强调色'), {
      target: { value: '#b83227' },
    })

    // Verify CSS variables, live readouts, and @page rule
    expect(paper.style.getPropertyValue('--body-size')).toBe('10.5pt')
    expect(paper.style.getPropertyValue('--leading')).toBe('1.45')
    expect(paper.style.getPropertyValue('--para-gap')).toBe('3.6pt')
    expect(paper.style.getPropertyValue('--margin-x')).toBe('12mm')
    expect(paper.style.getPropertyValue('--margin-y')).toBe('10mm')
    expect(paper.style.getPropertyValue('--brand')).toBe('#1f4e79')
    expect(paper.style.getPropertyValue('--accent')).toBe('#b83227')
    expect(document.getElementById('page-rule')?.textContent).toContain('margin: 10mm 12mm')

    expect(within(sidebar).getByText('10.5 pt')).toBeInTheDocument()
    expect(within(sidebar).getByText('1.45')).toBeInTheDocument()
    expect(within(sidebar).getByText('3.6 pt')).toBeInTheDocument()
    expect(within(sidebar).getByText('12 mm')).toBeInTheDocument()
    expect(within(sidebar).getByText('10 mm')).toBeInTheDocument()
    expect(within(sidebar).getByText('#1f4e79')).toBeInTheDocument()
    expect(within(sidebar).getByText('#b83227')).toBeInTheDocument()

    // Flush and unmount: verify @page style element is cleaned up
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()
    expect(document.getElementById('page-rule')).toBeNull()

    // Reload and verify all layout settings and @page rule persist
    await renderEditorApp({ repository })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.style.getPropertyValue('--body-size')).toBe('10.5pt')
    expect(reloadedPaper.style.getPropertyValue('--leading')).toBe('1.45')
    expect(reloadedPaper.style.getPropertyValue('--para-gap')).toBe('3.6pt')
    expect(reloadedPaper.style.getPropertyValue('--margin-x')).toBe('12mm')
    expect(reloadedPaper.style.getPropertyValue('--margin-y')).toBe('10mm')
    expect(reloadedPaper.style.getPropertyValue('--brand')).toBe('#1f4e79')
    expect(reloadedPaper.style.getPropertyValue('--accent')).toBe('#b83227')
    expect(document.getElementById('page-rule')?.textContent).toContain('margin: 10mm 12mm')
  })

  it('switches preview zoom modes (125%, 100%, fit), syncs wrapper dimensions, displays pagination status, and toggles narrow-screen tools panel', async () => {
    const user = userEvent.setup()
    await renderEditorApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const paperWrap = document.getElementById('paperWrap') as HTMLElement
    expect(paperWrap).not.toBeNull()

    // Initial pagination status in jsdom fallback A4 dimensions fits 1 page
    expect(screen.getByText('A4 · 当前内容适合 1 页')).toBeInTheDocument()

    // Switch zoom to 125%
    await user.click(screen.getByRole('button', { name: /预览缩放/ }))
    const listbox = await screen.findByRole('listbox')
    await user.click(within(listbox).getByRole('option', { name: '125%' }))
    expect(paper.style.transform).toBe('scale(1.25)')
    const widthAt125 = Number.parseFloat(paperWrap.style.width)
    const heightAt125 = Number.parseFloat(paperWrap.style.height)

    // Switch zoom to 100%
    await user.click(screen.getByRole('button', { name: /预览缩放/ }))
    const listbox2 = await screen.findByRole('listbox')
    await user.click(within(listbox2).getByRole('option', { name: '100%' }))
    expect(paper.style.transform).toBe('scale(1)')
    const widthAt100 = Number.parseFloat(paperWrap.style.width)
    const heightAt100 = Number.parseFloat(paperWrap.style.height)
    expect(widthAt125 / widthAt100).toBeCloseTo(1.25, 2)
    expect(heightAt125 / heightAt100).toBeCloseTo(1.25, 2)

    // Switch back to fit
    await user.click(screen.getByRole('button', { name: /预览缩放/ }))
    const listbox3 = await screen.findByRole('listbox')
    await user.click(within(listbox3).getByRole('option', { name: '适应屏幕' }))
    expect(paper.style.transform).toBe('scale(1)')

    // Window resize recomputes paper scale from latest stage dimensions
    const stageEl = document.getElementById('stage') as HTMLElement
    Object.defineProperty(paper, 'offsetWidth', { configurable: true, value: 800 })
    Object.defineProperty(paper, 'scrollHeight', { configurable: true, value: 1120 })
    Object.defineProperty(stageEl, 'clientWidth', { configurable: true, value: 410 })
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(paper.style.transform).toBe('scale(0.5)')

    // Narrow-screen sidebar toggle button is in the topbar and controls #editor-sidebar
    const mobileToggle = screen.getByRole('button', { name: /展开排版与编辑工具/ })
    expect(mobileToggle).toHaveAttribute('aria-expanded', 'false')
    expect(mobileToggle).toHaveAttribute('aria-controls', 'editor-sidebar')
    expect(document.getElementById('editor-sidebar')).not.toBeNull()

    await user.click(mobileToggle)
    expect(screen.getByRole('button', { name: /收起排版与编辑工具/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('blurs active editable field, flushes latest edits to storage, and triggers native print from both topbar and sidebar', async () => {
    const user = userEvent.setup()
    const onPrint = vi.fn()
    const { repository, resumeId } = await renderEditorApp({ debounceMs: 5000, onPrint })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')
    nameEl.focus()
    nameEl.textContent = '打印落盘验证'
    fireEvent.input(nameEl)

    // Pending debounce has not written to repository yet
    const beforePrint = await repository.get(resumeId)
    expect(beforePrint?.document.header.name).toEqual([{ type: 'text', text: '陈屿' }])

    // Topbar export PDF button blurs active field, flushes immediately, and calls print
    await user.click(screen.getByRole('button', { name: /导出 PDF \/ 打印/ }))
    expect(document.activeElement).not.toBe(nameEl)
    const afterPrint = await repository.get(resumeId)
    expect(afterPrint?.document.header.name).toEqual([{ type: 'text', text: '打印落盘验证' }])
    expect(onPrint).toHaveBeenCalledTimes(1)

    // Sidebar print button also triggers print
    await user.click(screen.getByRole('button', { name: /打印 \/ 系统另存为 PDF/ }))
    expect(onPrint).toHaveBeenCalledTimes(2)
  })
})
