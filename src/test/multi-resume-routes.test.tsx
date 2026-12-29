import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import { DEFAULT_SAMPLE_RESUME_TITLE, createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { WORKSPACE_STORAGE_KEY, createMemoryStorage } from '@/store/storage'
import { renderFullApp } from '@/test/render-app'

function setEditableText(element: HTMLElement, nextText: string) {
  element.textContent = nextText
  fireEvent.input(element)
}

describe('Multi-Resume Management - Slice 01 Repository, Migration, and Dual Routes', () => {
  it('seeds one default sample resume on fresh visit to /, opens its editor on click, and returns to /', async () => {
    const user = userEvent.setup()
    const { router } = await renderFullApp({ initialPath: '/' })

    // Dashboard displays the seeded sample resume
    const item = await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) })
    expect(item).toBeInTheDocument()

    // Click to enter editor route
    await user.click(item)
    const paper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(router.state.location.pathname).toMatch(/^\/editor\/.+/)
    expect(within(paper).getByText('陈屿')).toBeInTheDocument()

    // Return to dashboard via topbar button
    await user.click(screen.getByRole('button', { name: '返回管理页' }))
    expect(
      await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('migrates legacy v1 localStorage draft once on / and preserves edits across reloads', async () => {
    const user = userEvent.setup()
    const legacy = createDefaultWorkspaceData('2026-12-20T09:00:00.000Z')
    legacy.draft.document.header.name = [{ type: 'text', text: '老用户王明' }]
    legacy.draft.settings.fontSize = 10.6

    const legacyStorage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: JSON.stringify(legacy),
    })

    const repository = createMemoryResumeRepository({ legacyStorage })
    const { unmount } = await renderFullApp({ repository, initialPath: '/', debounceMs: 10 })

    const migratedLink = await screen.findByRole('link', { name: /老用户王明的简历/ })
    await user.click(migratedLink)

    const paper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(paper).getByLabelText('姓名').textContent).toBe('老用户王明')
    expect(paper.style.getPropertyValue('--body-size')).toBe('10.6pt')

    // Edit and return to dashboard (flushes pending changes)
    setEditableText(within(paper).getByLabelText('姓名'), '王明-新版')
    await user.click(screen.getByRole('button', { name: '返回管理页' }))
    await screen.findByRole('link', { name: /老用户王明的简历/ })

    // Remount app with same repository: must not re-migrate old localStorage content
    unmount()
    await renderFullApp({ repository, initialPath: '/', debounceMs: 10 })
    await user.click(await screen.findByRole('link', { name: /老用户王明的简历/ }))

    const reloadedPaper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(reloadedPaper).getByLabelText('姓名').textContent).toBe('王明-新版')
  })

  it('orders resumes by updatedAt desc, isolates edits per resumeId, and flushes pending debounced edits before returning to /', async () => {
    const user = userEvent.setup()
    const older = createDefaultResumeRecord({
      id: 'resume-a',
      title: '后端研发简历',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    })
    older.document.header.name = [{ type: 'text', text: '张后端' }]

    const newer = createDefaultResumeRecord({
      id: 'resume-b',
      title: '前端架构简历',
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    })
    newer.document.header.name = [{ type: 'text', text: '李前端' }]

    let tick = Date.parse('2026-12-28T12:00:00.000Z')
    const now = () => {
      tick += 1000
      return new Date(tick).toISOString()
    }

    const repository = createMemoryResumeRepository({
      initialRecords: [older, newer],
      now,
    })

    // Use a long debounce (5000ms) to verify returning to dashboard flushes pending edits immediately
    await renderFullApp({ repository, initialPath: '/', debounceMs: 5000, now })

    const initialLinks = await screen.findAllByRole('link')
    expect(initialLinks.map((el) => el.textContent)).toEqual([
      expect.stringContaining('前端架构简历'),
      expect.stringContaining('后端研发简历'),
    ])

    // Open older resume (resume-a), edit name, and immediately click 返回管理页
    await user.click(screen.getByRole('link', { name: /后端研发简历/ }))
    const paperA = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(paperA).getByLabelText('姓名').textContent).toBe('张后端')

    setEditableText(within(paperA).getByLabelText('姓名'), '张后端-已更新')
    await user.click(screen.getByRole('button', { name: '返回管理页' }))

    // Now resume-a has a newer updatedAt so it appears FIRST on the dashboard
    const reorderedLinks = await screen.findAllByRole('link')
    expect(reorderedLinks.map((el) => el.textContent)).toEqual([
      expect.stringContaining('后端研发简历'),
      expect.stringContaining('前端架构简历'),
    ])

    // Open resume-b -> completely unaffected
    await user.click(screen.getByRole('link', { name: /前端架构简历/ }))
    const paperB = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(paperB).getByLabelText('姓名').textContent).toBe('李前端')

    // Go back and reopen resume-a -> flushed edit is persisted
    await user.click(screen.getByRole('button', { name: '返回管理页' }))
    await user.click(await screen.findByRole('link', { name: /后端研发简历/ }))
    const reloadedPaperA = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(reloadedPaperA).getByLabelText('姓名').textContent).toBe('张后端-已更新')
  })

  it('shows a clear not-found view for nonexistent /editor/$resumeId with a button back to /', async () => {
    const user = userEvent.setup()
    const { router } = await renderFullApp({ initialPath: '/editor/does-not-exist' })

    expect(await screen.findByText(/未找到该简历/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '返回管理页' }))

    expect(
      await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('shows a non-blocking degraded storage warning on dashboard and editor when repository is degraded', async () => {
    const user = userEvent.setup()
    const repository = createMemoryResumeRepository({
      degraded: true,
      degradedReason: '浏览器本地存储不可用，当前仅在内存会话中编辑，请及时导出 JSON 备份',
    })

    await renderFullApp({ repository, initialPath: '/' })

    expect(await screen.findByRole('alert')).toHaveTextContent(/内存会话/)

    await user.click(screen.getByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) }))
    await screen.findByRole('article', { name: '可编辑简历' })
    expect(screen.getByRole('status')).toHaveTextContent(/内存会话|不可用|导出/)
  })
})
