import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderFullApp } from '@/test/render-app'

function selectTextRange(node: Text, start: number, end: number) {
  const selection = window.getSelection()!
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent(document, new Event('selectionchange'))
}

function placeCaret(node: Node, offset: number) {
  const host =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement).closest<HTMLElement>('[contenteditable="true"]')
      : node.parentElement?.closest<HTMLElement>('[contenteditable="true"]')
  host?.focus()
  const selection = window.getSelection()!
  const range = document.createRange()
  range.setStart(node, offset)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent(document, new Event('selectionchange'))
}

function dispatchPaste(target: HTMLElement, data: { html?: string; plain?: string }) {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
    clipboardData: { getData: (type: string) => string }
  }
  event.clipboardData = {
    getData: (type: string) => {
      if (type === 'text/html') return data.html ?? ''
      if (type === 'text/plain') return data.plain ?? ''
      return ''
    },
  }
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ResumeWorkspaceApp - Slice 02 Inline Rich Text, Paste, and Links', () => {
  it('toggles bold via sidebar button (preserving selection) and Cmd/Ctrl+B, and supports text undo', async () => {
    const user = userEvent.setup()
    await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const detailEl = within(paper).getByLabelText('教育详情')
    const textNode = detailEl.firstChild as Text
    const targetPhrase = '统计学'
    const startIdx = textNode.data.indexOf(targetPhrase)
    expect(startIdx).toBeGreaterThan(-1)

    detailEl.focus()
    selectTextRange(textNode, startIdx, startIdx + targetPhrase.length)

    // Clicking sidebar button should not drop selection (mousedown default prevented)
    const boldBtn = screen.getByRole('button', { name: /加粗/ })
    const mouseDownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    act(() => {
      boldBtn.dispatchEvent(mouseDownEvent)
    })
    expect(mouseDownEvent.defaultPrevented).toBe(true)

    await user.click(boldBtn)
    expect(detailEl.querySelector('b')?.textContent).toBe('统计学')

    // Toggle bold off via Cmd+B
    const boldTextNode = detailEl.querySelector('b')!.firstChild as Text
    selectTextRange(boldTextNode, 0, boldTextNode.data.length)
    fireEvent.keyDown(detailEl, { key: 'b', metaKey: true })
    expect(detailEl.querySelector('b')).toBeNull()

    // Toggle bold back on via Ctrl+B
    const restoredTextNode = detailEl.firstChild as Text
    const idx2 = restoredTextNode.data.indexOf(targetPhrase)
    selectTextRange(restoredTextNode, idx2, idx2 + targetPhrase.length)
    fireEvent.keyDown(detailEl, { key: 'b', ctrlKey: true })
    expect(detailEl.querySelector('b')?.textContent).toBe('统计学')

    // Undo text reverts the bold formatting
    const undoBtn = screen.getByRole('button', { name: /撤销文字/ })
    await user.click(undoBtn)
    expect(within(paper).getByLabelText('教育详情').querySelector('b')).toBeNull()
  })

  it('creates, validates, edits, removes, and inserts links via HeroUI modal and persists across reload', async () => {
    const user = userEvent.setup()
    const onOpenExternalUrl = vi.fn()
    const { storage, unmount } = await renderFullApp({ onOpenExternalUrl, debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const contactEl = within(paper).getByLabelText('联系方式')
    const contactText = contactEl.firstChild as Text
    const targetWord = 'lin.mu@example.com'
    const startIdx = contactText.data.indexOf(targetWord)
    expect(startIdx).toBeGreaterThan(-1)

    // 1. Select text and open Link modal
    contactEl.focus()
    selectTextRange(contactText, startIdx, startIdx + targetWord.length)
    await user.click(screen.getByRole('button', { name: /插入 \/ 编辑链接/ }))

    const dialog = await screen.findByRole('dialog')
    const textInput = within(dialog).getByLabelText('显示文字') as HTMLInputElement
    const urlInput = within(dialog).getByLabelText('链接地址') as HTMLInputElement
    expect(textInput.value).toBe('lin.mu@example.com')
    expect(within(dialog).queryByRole('button', { name: '取消链接' })).toBeNull()

    // 2. Reject invalid URL with clear error
    await user.clear(urlInput)
    await user.type(urlInput, 'javascript:alert(1)')
    await user.click(within(dialog).getByRole('button', { name: '确定' }))
    expect(within(dialog).getByText(/请输入有效的网址/)).toBeInTheDocument()

    // 3. Auto-complete bare domain with https://
    await user.clear(textInput)
    await user.type(textInput, 'GitHub 主页')
    await user.clear(urlInput)
    await user.type(urlInput, 'github.com/linmu/resume')
    await user.click(within(dialog).getByRole('button', { name: '确定' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const anchor = contactEl.querySelector('a')!
    expect(anchor).not.toBeNull()
    expect(anchor.getAttribute('href')).toBe('https://github.com/linmu/resume')
    expect(anchor.textContent).toBe('GitHub 主页')
    expect(anchor.getAttribute('title')).toContain('https://github.com/linmu/resume')

    // 4. Normal click edits without navigating; Cmd/Ctrl + click opens external URL
    const normalClick = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => {
      anchor.dispatchEvent(normalClick)
    })
    expect(normalClick.defaultPrevented).toBe(true)
    expect(onOpenExternalUrl).not.toHaveBeenCalled()

    const cmdClick = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })
    act(() => {
      anchor.dispatchEvent(cmdClick)
    })
    expect(cmdClick.defaultPrevented).toBe(true)
    expect(onOpenExternalUrl).toHaveBeenCalledWith('https://github.com/linmu/resume')

    // 5. Reopen modal with caret inside link -> prefills and supports mailto auto-completion
    placeCaret(anchor.firstChild!, 2)
    await user.click(screen.getByRole('button', { name: /插入 \/ 编辑链接/ }))

    const editDialog = await screen.findByRole('dialog')
    expect((within(editDialog).getByLabelText('显示文字') as HTMLInputElement).value).toBe(
      'GitHub 主页',
    )
    expect((within(editDialog).getByLabelText('链接地址') as HTMLInputElement).value).toBe(
      'https://github.com/linmu/resume',
    )
    expect(within(editDialog).getByRole('button', { name: '取消链接' })).toBeInTheDocument()

    const editUrlInput = within(editDialog).getByLabelText('链接地址')
    await user.clear(editUrlInput)
    await user.type(editUrlInput, 'lin.mu@example.com')
    await user.click(within(editDialog).getByRole('button', { name: '确定' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(contactEl.querySelector('a')?.getAttribute('href')).toBe('mailto:lin.mu@example.com')

    // 6. Persist via pagehide flush and reload -> link stays intact
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    const reloaded = await renderFullApp({ storage, onOpenExternalUrl, debounceMs: 10 })
    const reloadedContact = within(reloaded.getByRole('article', { name: '可编辑简历' })).getByLabelText(
      '联系方式',
    )
    const reloadedAnchor = reloadedContact.querySelector('a')!
    expect(reloadedAnchor).not.toBeNull()
    expect(reloadedAnchor.getAttribute('href')).toBe('mailto:lin.mu@example.com')
    expect(reloadedAnchor.textContent).toBe('GitHub 主页')

    // 7. Remove link keeps text intact
    placeCaret(reloadedAnchor.firstChild!, 1)
    await user.click(screen.getByRole('button', { name: /插入 \/ 编辑链接/ }))
    const removeDialog = await screen.findByRole('dialog')
    await user.click(within(removeDialog).getByRole('button', { name: '取消链接' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(reloadedContact.querySelector('a')).toBeNull()
    expect(reloadedContact.textContent).toContain('GitHub 主页')

    // 8. Insert brand new link at collapsed caret position
    placeCaret(reloadedContact.lastChild!, (reloadedContact.lastChild as Text).data.length)
    await user.click(screen.getByRole('button', { name: /插入 \/ 编辑链接/ }))
    const insertDialog = await screen.findByRole('dialog')
    await user.type(within(insertDialog).getByLabelText('显示文字'), '在线演示')
    await user.type(within(insertDialog).getByLabelText('链接地址'), 'demo.example.com/app')
    await user.click(within(insertDialog).getByRole('button', { name: '确定' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    const insertedAnchor = reloadedContact.querySelector('a')!
    expect(insertedAnchor.textContent).toBe('在线演示')
    expect(insertedAnchor.getAttribute('href')).toBe('https://demo.example.com/app')
  })

  it('pastes sanitized mixed bold/links, breaks out of bold/link boundaries, and auto-linkifies bare URLs on blur', async () => {
    vi.useFakeTimers()
    const { storage, unmount } = await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const backgroundEl = within(paper).getAllByLabelText('项目背景')[0]!

    // 1. Caret at end of <b>项目背景：</b> -> pasting plain text breaks OUT of <b>
    const boldLead = backgroundEl.querySelector('b')!
    const boldText = boldLead.firstChild as Text
    backgroundEl.focus()
    placeCaret(boldText, boldText.data.length)

    dispatchPaste(backgroundEl, { plain: '普通补充说明' })
    expect(boldLead.textContent).toBe('项目背景：')
    expect(backgroundEl.textContent).toContain('项目背景：普通补充说明')
    const allBoldText = Array.from(backgroundEl.querySelectorAll('b'))
      .map((el) => el.textContent)
      .join('')
    expect(allBoldText).not.toContain('普通补充说明')

    // 2. Paste HTML with link + mixed bold + dangerous protocol into education detail
    const detailEl = within(paper).getByLabelText('教育详情')
    detailEl.focus()
    placeCaret(detailEl.firstChild!, (detailEl.firstChild as Text).data.length)

    dispatchPaste(detailEl, {
      html: '<b style="font-weight:normal">作品集：<a href="https://example.com/work"><b>精选</b>项目</a>，<a href="javascript:alert(1)">忽略协议</a></b>',
    })

    const link = detailEl.querySelector('a')!
    expect(link).not.toBeNull()
    expect(link.getAttribute('href')).toBe('https://example.com/work')
    expect(link.querySelector('b')?.textContent).toBe('精选')
    expect(detailEl.querySelectorAll('a').length).toBe(1)
    expect(detailEl.textContent).toContain('忽略协议')

    // 3. Caret at end of link -> pasting plain text breaks OUT of <a>, and pasting another link never nests <a>
    const lastInLink = link.lastChild as Text
    placeCaret(lastInLink, lastInLink.data.length)
    dispatchPaste(detailEl, { plain: '（外部备注）' })
    expect(link.textContent).not.toContain('外部备注')

    placeCaret(link.firstChild!, 1)
    dispatchPaste(detailEl, { html: '<a href="https://github.com/a/b">GitHub</a>' })
    expect(detailEl.querySelector('a a')).toBeNull()

    // 4. Typing a bare URL and blurring auto-converts it to a link and persists across reload
    const contactEl = within(paper).getByLabelText('联系方式')
    contactEl.textContent =
      '主页：https://github.com/user/repo，文档 (https://en.wikipedia.org/wiki/React_(software))。'
    fireEvent.input(contactEl)
    fireEvent.blur(contactEl)

    const links = Array.from(contactEl.querySelectorAll('a'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://github.com/user/repo',
      'https://en.wikipedia.org/wiki/React_(software)',
    ])

    act(() => {
      vi.advanceTimersByTime(350)
    })
    unmount()

    const reloaded = await renderFullApp({ storage })
    const reloadedContact = within(reloaded.getByRole('article', { name: '可编辑简历' })).getByLabelText(
      '联系方式',
    )
    expect(
      Array.from(reloadedContact.querySelectorAll('a')).map((a) => a.getAttribute('href')),
    ).toEqual([
      'https://github.com/user/repo',
      'https://en.wikipedia.org/wiki/React_(software)',
    ])
  })
})
