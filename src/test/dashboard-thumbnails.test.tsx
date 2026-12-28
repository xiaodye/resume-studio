import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { renderFullApp } from '@/test/render-app'

describe('Multi-Resume Management - Slice 03 Live Read-Only A4 Thumbnails', () => {
  it('renders live read-only A4 thumbnails with theme colors, logo, photo, and zero contenteditable or @page pollution', async () => {
    const user = userEvent.setup()

    const custom = createDefaultResumeRecord({
      id: 'thumb-1',
      title: '字节前端定制版',
      now: '2026-12-28T10:30:00.000Z',
    })
    custom.document.header.name = [{ type: 'text', text: '林清歌' }]
    custom.document.header.target = [{ type: 'text', text: '求职意向：资深前端工程师' }]
    custom.document.header.contacts[0]!.content = [
      { type: 'text', text: '主页：' },
      {
        type: 'link',
        href: 'https://github.com/example/resume',
        children: [{ type: 'text', text: 'GitHub', bold: true }],
      },
    ]
    custom.document.header.photoDataUrl = 'data:image/png;base64,THUMBPHOTO'
    custom.settings = {
      ...custom.settings,
      brandColor: '#225577',
      accentColor: '#cc4433',
      marginX: 11,
      marginY: 8,
      showPhoto: true,
    }

    const noPhoto = createDefaultResumeRecord({
      id: 'thumb-2',
      title: '空照片占位隐藏测试',
      now: '2026-12-27T09:00:00.000Z',
    })
    noPhoto.document.header.photoDataUrl = null
    noPhoto.settings = { ...noPhoto.settings, showPhoto: true }

    const repository = createMemoryResumeRepository({
      initialRecords: [custom, noPhoto],
    })

    const { router } = await renderFullApp({ repository, initialPath: '/' })

    const firstCardLink = await screen.findByRole('link', { name: /字节前端定制版/ })
    expect(
      within(firstCardLink).getAllByText('求职意向：资深前端工程师').length,
    ).toBeGreaterThanOrEqual(2)
    expect(within(firstCardLink).getByText(/2026-12-28/)).toBeInTheDocument()

    // Live read-only A4 paper rendered inside thumbnail without duplicate #resume id
    const papers = Array.from(document.querySelectorAll<HTMLElement>('.resume-paper.read-only'))
    expect(papers).toHaveLength(2)
    expect(document.getElementById('resume')).toBeNull()
    expect(document.getElementById('page-rule')).toBeNull()

    // No contenteditable, no interactive logo buttons, no nested anchors, no selection outlines inside thumbnails
    for (const paper of papers) {
      expect(paper.querySelectorAll('[contenteditable="true"]')).toHaveLength(0)
      expect(paper.querySelectorAll('[role="button"]')).toHaveLength(0)
      expect(paper.querySelectorAll('a')).toHaveLength(0)
      expect(paper.querySelectorAll('.selected')).toHaveLength(0)
    }

    // First thumbnail faithfully reflects document content, hyperlinks (as non-interactive span), theme colors, margins, logos, and portrait photo
    const firstPaper = papers[0]!
    expect(firstPaper.textContent).toContain('林清歌')
    expect(firstPaper.querySelector('.resume-link-readonly')?.textContent).toBe('GitHub')
    expect(firstPaper.querySelectorAll('img.company-logo').length).toBeGreaterThanOrEqual(2)
    expect(firstPaper.style.getPropertyValue('--brand')).toBe('#225577')
    expect(firstPaper.style.getPropertyValue('--accent')).toBe('#cc4433')
    expect(firstPaper.style.getPropertyValue('--margin-x')).toBe('11mm')
    expect(firstPaper.style.getPropertyValue('--margin-y')).toBe('8mm')
    expect(firstPaper.querySelector<HTMLImageElement>('img.portrait')?.src).toBe(
      'data:image/png;base64,THUMBPHOTO',
    )

    // Second thumbnail hides empty portrait placeholder even when showPhoto is true
    const secondPaper = papers[1]!
    expect(secondPaper.querySelector('.portrait-placeholder')).toBeNull()

    // Clicking action menu does NOT navigate away from /
    await user.click(screen.getByRole('button', { name: /更多操作.*字节前端定制版/ }))
    expect(await screen.findByRole('menuitem', { name: '重命名' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    await user.keyboard('{Escape}')

    // Clicking thumbnail area navigates directly into /editor/$resumeId
    const firstThumbContainer = firstPaper.closest<HTMLElement>('[aria-hidden="true"]')!
    await user.click(firstThumbContainer)
    const editorPaper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(router.state.location.pathname).toBe('/editor/thumb-1')
    expect(within(editorPaper).getByLabelText('姓名').textContent).toBe('林清歌')
    expect(document.getElementById('page-rule')).not.toBeNull()
  })
})
