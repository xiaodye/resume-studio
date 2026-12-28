import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { renderFullApp } from '@/test/render-app'

function setEditableText(element: HTMLElement, nextText: string) {
  element.textContent = nextText
  fireEvent.input(element)
}

function createClock(startIso = '2026-12-28T14:00:00.000Z') {
  let current = Date.parse(startIso)
  return () => {
    current += 1000
    return new Date(current).toISOString()
  }
}

describe('Multi-Resume Management - Slice 04 Editor Inline Rename and Quick Switcher', () => {
  it('supports inline title rename via Enter and blur, cancels on Escape, rejects blank input with warning, and persists across reload', async () => {
    const user = userEvent.setup()
    const now = createClock()
    const record = createDefaultResumeRecord({
      id: 'resume-inline-1',
      title: '初始简历标题',
      now: '2026-12-28T10:00:00.000Z',
    })
    const repository = createMemoryResumeRepository({ initialRecords: [record], now })

    const { unmount } = await renderFullApp({
      repository,
      initialPath: '/editor/resume-inline-1',
      debounceMs: 5000,
      now,
    })

    await screen.findByRole('article', { name: '可编辑简历' })

    // 1. Click title -> Esc cancels without changing title
    await user.click(screen.getByRole('button', { name: /编辑简历标题/ }))
    const inputEsc = screen.getByRole('textbox', { name: '简历标题' }) as HTMLInputElement
    expect(inputEsc.value).toBe('初始简历标题')
    await user.clear(inputEsc)
    await user.type(inputEsc, '临时放弃的名称')
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('textbox', { name: '简历标题' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /编辑简历标题/ })).toHaveTextContent('初始简历标题')
    expect((await repository.get('resume-inline-1'))?.title).toBe('初始简历标题')

    // 2. Blank input reverts to original title and shows a clear warning
    await user.click(screen.getByRole('button', { name: /编辑简历标题/ }))
    const inputBlank = screen.getByRole('textbox', { name: '简历标题' })
    await user.clear(inputBlank)
    await user.type(inputBlank, '   ')
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: /编辑简历标题/ })).toHaveTextContent('初始简历标题')
    expect(await screen.findByText(/简历标题不能为空/)).toBeInTheDocument()
    expect((await repository.get('resume-inline-1'))?.title).toBe('初始简历标题')

    // 3. Valid rename via Enter trims spaces and persists immediately
    await user.click(screen.getByRole('button', { name: /编辑简历标题/ }))
    const inputEnter = screen.getByRole('textbox', { name: '简历标题' })
    await user.clear(inputEnter)
    await user.type(inputEnter, '  字节前端主简历  ')
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: /编辑简历标题/ })).toHaveTextContent('字节前端主简历')
    expect((await repository.get('resume-inline-1'))?.title).toBe('字节前端主简历')

    // 4. Valid rename via blur also persists
    await user.click(screen.getByRole('button', { name: /编辑简历标题/ }))
    const inputBlur = screen.getByRole('textbox', { name: '简历标题' })
    await user.clear(inputBlur)
    await user.type(inputBlur, '腾讯前端定制版')
    fireEvent.blur(inputBlur)

    expect(await screen.findByRole('button', { name: /编辑简历标题/ })).toHaveTextContent(
      '腾讯前端定制版',
    )
    expect((await repository.get('resume-inline-1'))?.title).toBe('腾讯前端定制版')

    // 5. Remounting editor retains the persisted title
    unmount()
    await renderFullApp({ repository, initialPath: '/editor/resume-inline-1', now })
    await screen.findByRole('article', { name: '可编辑简历' })
    expect(screen.getByRole('button', { name: /编辑简历标题/ })).toHaveTextContent('腾讯前端定制版')
  })

  it('switches between resumes via topbar dropdown, flushes pending debounced edits before switching, and isolates undo stacks & modals', async () => {
    const user = userEvent.setup()
    const now = createClock('2026-12-28T15:00:00.000Z')

    const resumeA = createDefaultResumeRecord({
      id: 'resume-a',
      title: 'A 简历 · 通用版',
      createdAt: '2026-12-26T08:00:00.000Z',
      updatedAt: '2026-12-27T12:00:00.000Z',
    })
    resumeA.document.header.name = [{ type: 'text', text: '甲方姓名' }]

    const resumeB = createDefaultResumeRecord({
      id: 'resume-b',
      title: 'B 简历 · AI 专项',
      createdAt: '2026-12-25T08:00:00.000Z',
      updatedAt: '2026-12-26T09:00:00.000Z',
    })
    resumeB.document.header.name = [{ type: 'text', text: '乙方姓名' }]

    const repository = createMemoryResumeRepository({
      initialRecords: [resumeA, resumeB],
      now,
    })

    // Long 5000ms debounce to prove switching flushes unsaved changes synchronously before navigation
    const { router } = await renderFullApp({
      repository,
      initialPath: '/editor/resume-a',
      debounceMs: 5000,
      now,
    })

    const paperA = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(paperA).getByLabelText('姓名').textContent).toBe('甲方姓名')

    // Populate text, education, experience, and bullet undo stacks + toggle a layout setting on Resume A
    setEditableText(within(paperA).getByLabelText('姓名'), '甲方姓名-防抖窗口内修改')
    await user.click(screen.getByRole('switch', { name: /显示证件照/ }))
    await user.click(screen.getByRole('button', { name: '删除教育经历' }))
    const firstBullet = paperA.querySelector('ul > li[contenteditable="true"]') as HTMLElement
    fireEvent.focus(firstBullet)
    fireEvent.click(firstBullet)
    await user.click(screen.getByRole('button', { name: '删除当前要点' }))
    await user.click(screen.getByRole('button', { name: '删除项目经历' }))

    expect(screen.getByRole('button', { name: '撤销文字' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销最近一次删除' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销删除要点' })).toBeEnabled()

    // Open quick switcher dropdown -> verify ordering (A before B), formatted timestamps, and current indicator
    await user.click(screen.getByRole('button', { name: '切换简历' }))
    const menuItems = await screen.findAllByRole('menuitem')
    expect(menuItems).toHaveLength(2)
    expect(menuItems[0]!.textContent).toContain('A 简历 · 通用版')
    expect(menuItems[0]!.textContent).toContain('2026-12-27')
    expect(menuItems[0]!.textContent).toContain('当前')
    expect(menuItems[1]!.textContent).toContain('B 简历 · AI 专项')
    expect(menuItems[1]!.textContent).toContain('2026-12-26')

    // Switch to Resume B
    await user.click(menuItems[1]!)

    const paperB = await screen.findByRole('article', { name: '可编辑简历' })
    expect(router.state.location.pathname).toBe('/editor/resume-b')
    expect(within(paperB).getByLabelText('姓名').textContent).toBe('乙方姓名')
    expect(screen.getByRole('button', { name: /编辑简历标题/ })).toHaveTextContent(
      'B 简历 · AI 专项',
    )

    // All undo stacks and bullet/layout state MUST be completely isolated on Resume B
    expect(screen.getByRole('button', { name: '撤销文字' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销最近一次删除' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销删除要点' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: /显示证件照/ })).not.toBeChecked()
    expect(paperB.querySelectorAll('ul > li.selected')).toHaveLength(0)

    // Switch back to Resume A -> both text and layout edits made within the 5000ms debounce window were flushed & preserved!
    await user.click(screen.getByRole('button', { name: '切换简历' }))
    await user.click(await screen.findByRole('menuitem', { name: /A 简历 · 通用版/ }))

    const paperAReloaded = await screen.findByRole('article', { name: '可编辑简历' })
    expect(router.state.location.pathname).toBe('/editor/resume-a')
    expect(within(paperAReloaded).getByLabelText('姓名').textContent).toBe(
      '甲方姓名-防抖窗口内修改',
    )
    expect(screen.getByRole('switch', { name: /显示证件照/ })).toBeChecked()
  })
})
