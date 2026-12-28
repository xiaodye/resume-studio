import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DEFAULT_SAMPLE_RESUME_TITLE, createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { renderFullApp } from '@/test/render-app'

function setEditableText(element: HTMLElement, nextText: string) {
  element.textContent = nextText
  fireEvent.input(element)
}

function createClock(startIso = '2026-12-28T10:00:00.000Z') {
  let current = Date.parse(startIso)
  return () => {
    current += 1000
    return new Date(current).toISOString()
  }
}

describe('Multi-Resume Management - Slice 02 Dashboard CRUD and Empty State', () => {
  it('creates a new resume from the default template and navigates directly to its editor', async () => {
    const user = userEvent.setup()
    const now = createClock()
    const repository = createMemoryResumeRepository({ now })

    const { router } = await renderFullApp({ repository, initialPath: '/', now })
    await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) })

    await user.click(screen.getByRole('button', { name: '新建简历' }))

    const paper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(router.state.location.pathname).toMatch(/^\/editor\/.+/)
    expect(within(paper).getByText('林沐')).toBeInTheDocument()

    // Persisted in repository as a distinct second record
    const all = await repository.list()
    expect(all).toHaveLength(2)
    expect(all[0]!.title).toBe('未命名简历')

    // Navigating back shows both resumes with the new one on top
    await user.click(screen.getByRole('button', { name: '返回管理页' }))
    const links = await screen.findAllByRole('link')
    expect(links).toHaveLength(2)
    expect(links[0]!.textContent).toContain('未命名简历')
  })

  it('duplicates a resume with deep-cloned content, settings, photo, and custom logo, isolating edits from the original', async () => {
    const user = userEvent.setup()
    const now = createClock()

    const original = createDefaultResumeRecord({
      id: 'orig-1',
      title: '前端核心版',
      now: '2026-12-25T09:00:00.000Z',
    })
    original.document.header.name = [{ type: 'text', text: '赵前端' }]
    original.document.header.photoDataUrl = 'data:image/png;base64,PHOTO123'
    original.document.sections.internships.items[0]!.logo = {
      type: 'custom',
      dataUrl: 'data:image/png;base64,LOGO456',
      name: '自上传Logo',
    }
    original.settings = {
      ...original.settings,
      fontSize: 10.6,
      brandColor: '#1f4e79',
      showPhoto: true,
    }

    const repository = createMemoryResumeRepository({
      initialRecords: [original],
      now,
    })

    await renderFullApp({ repository, initialPath: '/', debounceMs: 5000, now })

    await screen.findByRole('link', { name: /前端核心版/ })
    await user.click(screen.getByRole('button', { name: /更多操作.*前端核心版/ }))
    await user.click(await screen.findByRole('menuitem', { name: '复制为新简历' }))

    // New copy immediately appears at top of list
    const links = await screen.findAllByRole('link')
    expect(links).toHaveLength(2)
    expect(links[0]!.textContent).toContain('前端核心版 (副本)')
    expect(links[1]!.textContent).toContain('前端核心版')

    // Open copy, verify photo/logo/settings copied faithfully, then edit name
    await user.click(links[0]!)
    const copyPaper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(copyPaper).getByLabelText('姓名').textContent).toBe('赵前端')
    expect(within(copyPaper).getByAltText('个人照片')).toHaveAttribute(
      'src',
      'data:image/png;base64,PHOTO123',
    )
    expect(
      copyPaper.querySelector<HTMLImageElement>('.internship .company-bar img.company-logo')?.src,
    ).toBe('data:image/png;base64,LOGO456')
    expect(copyPaper.style.getPropertyValue('--body-size')).toBe('10.6pt')

    setEditableText(within(copyPaper).getByLabelText('姓名'), '赵前端-定向修改')
    await user.click(screen.getByRole('button', { name: '返回管理页' }))

    // Copy edit persisted and original remains completely untouched
    const updatedList = await repository.list()
    const persistedCopy = updatedList.find((r) => r.title === '前端核心版 (副本)')
    expect(persistedCopy?.document.header.name).toEqual([{ type: 'text', text: '赵前端-定向修改' }])

    await user.click(await screen.findByRole('link', { name: /^前端核心版(?! \(副本\))/ }))
    const originalPaper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(originalPaper).getByLabelText('姓名').textContent).toBe('赵前端')
  })

  it('renames a resume with whitespace trimming, rejects blank titles with validation error, and persists across reload', async () => {
    const user = userEvent.setup()
    const now = createClock()
    const repository = createMemoryResumeRepository({ now })

    const { unmount } = await renderFullApp({ repository, initialPath: '/', now })
    await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) })

    await user.click(
      screen.getByRole('button', { name: new RegExp(`更多操作.*${DEFAULT_SAMPLE_RESUME_TITLE}`) }),
    )
    await user.click(await screen.findByRole('menuitem', { name: '重命名' }))

    const dialog = await screen.findByRole('dialog', { name: '重命名简历' })
    const input = within(dialog).getByLabelText('简历名称') as HTMLInputElement
    expect(input.value).toBe(DEFAULT_SAMPLE_RESUME_TITLE)

    // Blank title is rejected with clear validation error
    await user.clear(input)
    await user.type(input, '    ')
    await user.click(within(dialog).getByRole('button', { name: '保存' }))
    expect(within(dialog).getByText(/不能为空/)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '重命名简历' })).toBeInTheDocument()

    // Valid title with surrounding spaces is trimmed and saved
    await user.clear(input)
    await user.type(input, '  2026 春招 · 字节前端  ')
    await user.click(within(dialog).getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('link', { name: /2026 春招 · 字节前端/ })).toBeInTheDocument()

    // Reload preserves renamed title
    unmount()
    await renderFullApp({ repository, initialPath: '/', now })
    expect(await screen.findByRole('link', { name: /2026 春招 · 字节前端/ })).toBeInTheDocument()
  })

  it('supports delete confirmation with cancel, quick JSON backup export, deletion down to 0 resumes, empty state persistence across reload, and creating from empty state', async () => {
    const user = userEvent.setup()
    const now = createClock()
    const downloads: Array<{ filename: string; content: string }> = []
    const repository = createMemoryResumeRepository({ now })

    const { unmount, router } = await renderFullApp({
      repository,
      initialPath: '/',
      now,
      onDownloadFile: (filename, content) => {
        downloads.push({ filename, content })
      },
    })

    await screen.findByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) })

    // 1. Open delete modal -> verify resume title shown & quick JSON backup works -> cancel has no side effects
    await user.click(
      screen.getByRole('button', { name: new RegExp(`更多操作.*${DEFAULT_SAMPLE_RESUME_TITLE}`) }),
    )
    await user.click(await screen.findByRole('menuitem', { name: '删除' }))

    const dialog = await screen.findByRole('dialog', { name: '删除简历' })
    expect(within(dialog).getByText(new RegExp(DEFAULT_SAMPLE_RESUME_TITLE))).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /先导出 JSON 备份/ }))
    expect(downloads).toHaveLength(1)
    expect(downloads[0]!.filename).toMatch(/\.json$/)
    expect(JSON.parse(downloads[0]!.content).schemaVersion).toBe(1)

    await user.click(within(dialog).getByRole('button', { name: '取消' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(
      screen.getByRole('link', { name: new RegExp(DEFAULT_SAMPLE_RESUME_TITLE) }),
    ).toBeInTheDocument()

    // 2. Delete the last resume -> enters 0-resume empty state
    await user.click(
      screen.getByRole('button', { name: new RegExp(`更多操作.*${DEFAULT_SAMPLE_RESUME_TITLE}`) }),
    )
    await user.click(await screen.findByRole('menuitem', { name: '删除' }))
    const confirmDialog = await screen.findByRole('dialog', { name: '删除简历' })
    await user.click(within(confirmDialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await screen.findByText(/已删除简历/)).toBeInTheDocument()
    expect(await screen.findByText(/还没有简历/)).toBeInTheDocument()
    expect(await repository.list()).toEqual([])

    // 3. Reloading page preserves 0-resume empty state (never re-seeds sample resume)
    unmount()
    const reloaded = await renderFullApp({ repository, initialPath: '/', now })
    expect(await screen.findByText(/还没有简历/)).toBeInTheDocument()
    expect(await repository.list()).toEqual([])

    // 4. Empty state CTA creates a new resume and navigates into editor
    const emptyStateCreateButtons = screen.getAllByRole('button', { name: '新建简历' })
    await user.click(emptyStateCreateButtons[emptyStateCreateButtons.length - 1]!)
    await screen.findByRole('article', { name: '可编辑简历' })
    expect(reloaded.router.state.location.pathname).toMatch(/^\/editor\/.+/)
    expect(router).toBeDefined()
  })
})
