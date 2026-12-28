import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildBackupFilename } from '@/backup/json-backup'
import { createDefaultWorkspaceData } from '@/domain/default-template'
import { createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { WORKSPACE_STORAGE_KEY, createMemoryStorage } from '@/store/storage'
import { renderEditorApp } from '@/test/render-app'

function setEditableText(element: HTMLElement, nextText: string) {
  element.textContent = nextText
  fireEvent.input(element)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ResumeWorkspaceApp - Slice 06 Reset Template and JSON Backup', () => {
  it('loads legacy v1 localStorage containing activeSlot/slots without degrading and persists edits to repository', async () => {
    vi.useFakeTimers()
    const base = createDefaultWorkspaceData('2026-12-20T08:00:00.000Z')
    base.draft.document.header.name = [{ type: 'text', text: '旧缓存用户' }]
    base.draft.settings.fontSize = 10.5

    const legacyPayload = {
      schemaVersion: 1,
      activeSlot: null,
      draft: base.draft,
      slots: [null, null, null],
    }

    const storage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: JSON.stringify(legacyPayload),
    })

    const { repository, resumeId } = await renderEditorApp({ storage, debounceMs: 200 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')
    expect(nameEl.textContent).toBe('旧缓存用户')
    expect(paper.style.getPropertyValue('--body-size')).toBe('10.5pt')

    setEditableText(nameEl, '精简模型用户')
    await act(async () => {
      vi.advanceTimersByTime(200)
    })

    const saved = await repository.get(resumeId)
    expect(saved).not.toBeNull()
    expect(saved?.document.header.name).toEqual([{ type: 'text', text: '精简模型用户' }])
    expect(saved?.settings.fontSize).toBe(10.5)
  })

  it('resets resume content to default template on confirmation while preserving layout settings and zoom, clearing undo stacks, and showing success toast', async () => {
    const user = userEvent.setup()

    const customWorkspace = createDefaultWorkspaceData('2026-12-20T08:00:00.000Z')
    customWorkspace.draft.document.header.name = [{ type: 'text', text: '自定义姓名' }]
    customWorkspace.draft.document.header.photoDataUrl = 'data:image/png;base64,AAAA'
    customWorkspace.draft.document.sections.internships.items[0]!.logo = {
      type: 'custom',
      dataUrl: 'data:image/png;base64,BBBB',
      name: '自定义Logo',
    }
    customWorkspace.draft.settings = {
      ...customWorkspace.draft.settings,
      fontSize: 11.2,
      brandColor: '#1f4e79',
      showPhoto: true,
    }

    const storage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: JSON.stringify(customWorkspace),
    })

    const { repository, resumeId } = await renderEditorApp({ storage, debounceMs: 5000 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    expect(within(paper).getByLabelText('姓名').textContent).toBe('自定义姓名')
    expect(paper.style.getPropertyValue('--body-size')).toBe('11.2pt')
    expect(paper.style.getPropertyValue('--brand')).toBe('#1f4e79')

    // Populate all four undo stacks (text, education, experience, bullet) and change Logo target selection
    setEditableText(within(paper).getByLabelText('姓名'), '改过一次的姓名')
    await user.click(screen.getByRole('button', { name: '删除教育经历' }))

    const firstBullet = paper.querySelector('ul > li[contenteditable="true"]') as HTMLElement
    fireEvent.focus(firstBullet)
    fireEvent.click(firstBullet)
    await user.click(screen.getByRole('button', { name: '删除当前要点' }))

    await user.click(screen.getByRole('button', { name: '删除项目经历' }))

    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销文字' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销最近一次删除' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销删除要点' })).toBeEnabled()

    // Pick a non-first Logo target in the sidebar
    const logoTargetTrigger = screen.getByRole('button', { name: /选择 Logo 所在公司或平台/ })
    await user.click(logoTargetTrigger)
    const logoOptions = await screen.findAllByRole('option')
    const secondLogoOption = logoOptions[logoOptions.length - 1]!
    const firstLogoOptionText = logoOptions[0]!.textContent ?? ''
    await user.click(secondLogoOption)

    // Switch zoom mode to 125% (view state should remain untouched)
    const zoomTrigger = screen.getByRole('button', { name: /预览缩放/ })
    await user.click(zoomTrigger)
    await user.click(await screen.findByRole('option', { name: '125%' }))
    expect(paper.style.transform).toBe('scale(1.25)')

    // Open 数据 dropdown -> 还原原始模板 -> cancel does nothing
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '还原原始模板' }))

    const dialog = await screen.findByRole('dialog', { name: '还原原始模板' })
    expect(within(dialog).getByText(/建议先导出 JSON 备份/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /导出 JSON 备份/ })).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '取消' }))
    expect(within(paper).getByLabelText('姓名').textContent).toBe('改过一次的姓名')
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeEnabled()

    // Open 数据 dropdown -> 还原原始模板 -> confirm
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '还原原始模板' }))

    const confirmDialog = await screen.findByRole('dialog', { name: '还原原始模板' })
    await user.click(within(confirmDialog).getByRole('button', { name: '确认还原' }))

    // Content restored to default template (including clearing custom photo & custom logo)
    expect(within(paper).getByLabelText('姓名').textContent).toBe('林沐')
    expect(within(paper).getByText('教育背景')).toBeInTheDocument()

    // Layout settings and zoom preserved
    expect(paper.style.getPropertyValue('--body-size')).toBe('11.2pt')
    expect(paper.style.getPropertyValue('--brand')).toBe('#1f4e79')
    expect(paper.style.transform).toBe('scale(1.25)')

    // All four undo stacks cleared & sidebar Logo target selection reset to first entry
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销文字' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销最近一次删除' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销删除要点' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /选择 Logo 所在公司或平台/ }).textContent).toContain(
      firstLogoOptionText.trim(),
    )

    // Persisted immediately to repository (without waiting for 5000ms debounce)
    const persisted = await repository.get(resumeId)
    expect(persisted?.document.header.name).toEqual([{ type: 'text', text: '林沐' }])
    expect(persisted?.document.header.photoDataUrl).toBeNull()
    expect(persisted?.document.sections.internships.items[0]?.logo?.type).toBe('builtin')
    expect(persisted?.settings.fontSize).toBe(11.2)
    expect(persisted?.settings.brandColor).toBe('#1f4e79')
    expect(persisted?.settings.showPhoto).toBe(true)

    // Success toast rendered
    expect(await screen.findByText(/已还原原始模板/)).toBeInTheDocument()
  })

  it('exports formatted JSON backup after flushing pending edits with sanitized filename, empty-name fallback, and modal quick export', async () => {
    const user = userEvent.setup()
    const downloads: Array<{ filename: string; content: string }> = []
    const record = createDefaultResumeRecord({
      id: 'export-test-1',
      title: '张/三: 测试*',
    })
    const repository = createMemoryResumeRepository({ initialRecords: [record] })

    const { resumeId } = await renderEditorApp({
      repository,
      resumeId: 'export-test-1',
      debounceMs: 5000,
      onDownloadFile: (filename, content) => {
        downloads.push({ filename, content })
      },
    })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')

    // Edit name (not yet flushed due to 5000ms debounce)
    setEditableText(nameEl, '张/三: 测试*')
    expect((await repository.get(resumeId))?.document.header.name).toEqual([
      { type: 'text', text: '林沐' },
    ])

    // Export from 数据 dropdown
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '导出 JSON 备份' }))

    // Pending edit was flushed to repository before download
    const flushed = await repository.get(resumeId)
    expect(flushed?.document.header.name).toEqual([{ type: 'text', text: '张/三: 测试*' }])

    expect(downloads).toHaveLength(1)
    expect(downloads[0]!.filename).toMatch(/^张-三-测试-简历备份-\d{8}-\d{4}\.json$/)
    // Pretty-printed with 2 spaces and carries optional v1 title
    expect(downloads[0]!.content).toContain('\n  "schemaVersion": 1,')
    const exported = JSON.parse(downloads[0]!.content) as {
      schemaVersion: number
      title?: string
      draft: { document: unknown; settings: unknown; updatedAt: string }
    }
    expect(exported.schemaVersion).toBe(1)
    expect(exported.title).toBe('张/三: 测试*')
    expect(exported.draft.document).toEqual(flushed?.document)
    expect(exported.draft.settings).toEqual(flushed?.settings)

    expect(await screen.findByText(/已导出 JSON 备份/)).toBeInTheDocument()

    // Empty name & empty title falls back to 未命名 and modal quick export button works too
    const blankDoc = structuredClone(flushed!.document)
    blankDoc.header.name = [{ type: 'text', text: '   ' }]
    expect(buildBackupFilename(blankDoc)).toMatch(/^未命名-简历备份-\d{8}-\d{4}\.json$/)

    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '还原原始模板' }))
    const dialog = await screen.findByRole('dialog', { name: '还原原始模板' })
    await user.click(within(dialog).getByRole('button', { name: /先导出 JSON 备份/ }))

    expect(downloads).toHaveLength(2)
    expect(downloads[1]!.filename).toMatch(/^张-三-测试-简历备份-\d{8}-\d{4}\.json$/)
  })

  it('round-trips export -> modify -> import with confirmation modal, cancel, same-file re-import, lossless restore, and undo clearing', async () => {
    const user = userEvent.setup()

    const initial = createDefaultWorkspaceData('2026-12-22T09:30:00.000Z')
    initial.draft.document.header.name = [{ type: 'text', text: '备份恢复测试' }]
    initial.draft.document.header.photoDataUrl = 'data:image/png;base64,CCCC'
    initial.draft.settings = {
      ...initial.draft.settings,
      fontSize: 10.8,
      brandColor: '#2d5a4c',
      showPhoto: true,
    }

    const storage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: JSON.stringify(initial),
    })
    const downloads: Array<{ filename: string; content: string }> = []

    const { repository, resumeId } = await renderEditorApp({
      storage,
      debounceMs: 5000,
      onDownloadFile: (filename, content) => {
        downloads.push({ filename, content })
      },
    })

    // 1. Export backup
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '导出 JSON 备份' }))
    expect(downloads).toHaveLength(1)
    const backupContent = downloads[0]!.content

    // 2. Modify document, delete education (populates undo stacks), and change photo switch
    const paper = screen.getByRole('article', { name: '可编辑简历' })
    setEditableText(within(paper).getByLabelText('姓名'), '被改掉的简历')
    await user.click(screen.getByRole('button', { name: '删除教育经历' }))
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '撤销文字' })).toBeEnabled()

    // 3. Click 数据 -> 导入 JSON 备份 triggers hidden file input, then upload exported file -> confirm dialog -> cancel
    const fileInput = screen.getByLabelText('选择 JSON 备份文件') as HTMLInputElement
    const clickSpy = vi.spyOn(fileInput, 'click')
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '导入 JSON 备份' }))
    expect(clickSpy).toHaveBeenCalledTimes(1)
    clickSpy.mockRestore()

    const backupFile = new File([backupContent], 'backup.json', { type: 'application/json' })
    await user.upload(fileInput, backupFile)

    const cancelDialog = await screen.findByRole('dialog', { name: '导入 JSON 备份' })
    expect(within(cancelDialog).getByText('备份恢复测试')).toBeInTheDocument()
    expect(within(cancelDialog).getByText('备份恢复测试的简历')).toBeInTheDocument()
    expect(within(cancelDialog).getByText(/2026/)).toBeInTheDocument()
    expect(within(cancelDialog).getByText(/建议先导出/)).toBeInTheDocument()
    expect(
      within(cancelDialog).getByRole('button', { name: /先导出 JSON 备份/ }),
    ).toBeInTheDocument()

    await user.click(within(cancelDialog).getByRole('button', { name: '取消' }))
    expect(within(paper).getByLabelText('姓名').textContent).toBe('被改掉的简历')
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeEnabled()

    // 4. Upload the exact same file again (input value was reset) -> confirm restores everything
    await user.upload(fileInput, backupFile)
    const confirmDialog = await screen.findByRole('dialog', { name: '导入 JSON 备份' })
    await user.click(within(confirmDialog).getByRole('button', { name: '确认导入' }))

    expect(within(paper).getByLabelText('姓名').textContent).toBe('备份恢复测试')
    expect(paper.style.getPropertyValue('--body-size')).toBe('10.8pt')
    expect(paper.style.getPropertyValue('--brand')).toBe('#2d5a4c')
    expect(screen.getByRole('button', { name: '撤销删除教育经历' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '撤销文字' })).toBeDisabled()

    // Immediately persisted to repository
    const persisted = await repository.get(resumeId)
    expect(persisted?.document.header.name).toEqual([{ type: 'text', text: '备份恢复测试' }])
    expect(persisted?.document.header.photoDataUrl).toBe('data:image/png;base64,CCCC')
    expect(persisted?.settings.fontSize).toBe(10.8)

    expect(await screen.findByText(/已导入 JSON 备份/)).toBeInTheDocument()
  })

  it('rejects non-JSON, missing fields, invalid types, and incompatible schemaVersion without modifying current data', async () => {
    const user = userEvent.setup()

    const safeWorkspace = createDefaultWorkspaceData('2026-12-22T09:00:00.000Z')
    safeWorkspace.draft.document.header.name = [{ type: 'text', text: '保护数据测试' }]
    const initialRaw = JSON.stringify(safeWorkspace)

    const storage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: initialRaw,
    })

    const { repository, resumeId } = await renderEditorApp({ storage, debounceMs: 5000 })
    const initialSnapshot = await repository.get(resumeId)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const fileInput = screen.getByLabelText('选择 JSON 备份文件') as HTMLInputElement

    // 1. Corrupted non-JSON
    await user.upload(
      fileInput,
      new File(['{broken json'], 'broken.json', { type: 'application/json' }),
    )
    expect(await screen.findByText(/不是有效的 JSON/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(paper).getByLabelText('姓名').textContent).toBe('保护数据测试')
    expect(await repository.get(resumeId)).toEqual(initialSnapshot)

    // 2. Missing required field (draft.document.header)
    await user.upload(
      fileInput,
      new File(
        [
          JSON.stringify({
            schemaVersion: 1,
            draft: {
              document: {},
              settings: safeWorkspace.draft.settings,
              updatedAt: '2026-12-22T09:00:00.000Z',
            },
          }),
        ],
        'missing-header.json',
        { type: 'application/json' },
      ),
    )
    expect(await screen.findByText(/draft\.document\.header/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(paper).getByLabelText('姓名').textContent).toBe('保护数据测试')
    expect(await repository.get(resumeId)).toEqual(initialSnapshot)

    // 3. Invalid field type (draft.document.header.name is number)
    const wrongTypePayload = structuredClone(safeWorkspace) as unknown as Record<string, unknown>
    const wrongDraft = wrongTypePayload.draft as Record<string, unknown>
    const wrongDoc = wrongDraft.document as Record<string, unknown>
    const wrongHeader = wrongDoc.header as Record<string, unknown>
    wrongHeader.name = 12345

    await user.upload(
      fileInput,
      new File([JSON.stringify(wrongTypePayload)], 'wrong-type.json', {
        type: 'application/json',
      }),
    )
    expect(await screen.findByText(/draft\.document\.header\.name/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(paper).getByLabelText('姓名').textContent).toBe('保护数据测试')
    expect(await repository.get(resumeId)).toEqual(initialSnapshot)

    // 4. Incompatible schemaVersion
    await user.upload(
      fileInput,
      new File([JSON.stringify({ ...safeWorkspace, schemaVersion: 2 })], 'future-version.json', {
        type: 'application/json',
      }),
    )
    expect(await screen.findByText(/版本不兼容/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(paper).getByLabelText('姓名').textContent).toBe('保护数据测试')
    expect(await repository.get(resumeId)).toEqual(initialSnapshot)
  })
})
