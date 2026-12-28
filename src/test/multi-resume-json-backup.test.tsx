import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import { createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { renderFullApp } from '@/test/render-app'

function createClock(startIso = '2026-12-28T16:00:00.000Z') {
  let current = Date.parse(startIso)
  return () => {
    current += 1000
    return new Date(current).toISOString()
  }
}

describe('Multi-Resume Management - Slice 05 Single-Resume JSON Import/Export and Isolation', () => {
  it('imports v1 backups (with and without title) as new resumes from dashboard, rejects invalid files safely, and recovers from 0-resume empty state', async () => {
    const user = userEvent.setup()
    const now = createClock()

    const existing = createDefaultResumeRecord({
      id: 'existing-1',
      title: '现有主简历',
      now: '2026-12-25T10:00:00.000Z',
    })
    existing.document.header.name = [{ type: 'text', text: '原主人' }]

    const repository = createMemoryResumeRepository({
      initialRecords: [existing],
      now,
    })

    await renderFullApp({ repository, initialPath: '/', now })
    await screen.findByRole('link', { name: /现有主简历/ })

    const fileInput = screen.getByLabelText('选择要导入的 JSON 简历文件') as HTMLInputElement

    // 1. Import a newer v1 JSON carrying an explicit `title`
    const titledPayload = createDefaultWorkspaceData('2026-12-26T09:00:00.000Z')
    titledPayload.draft.document.header.name = [{ type: 'text', text: '林青' }]
    titledPayload.draft.settings.brandColor = '#2d5a4c'
    const titledJson = JSON.stringify({ ...titledPayload, title: '2026 社招 · 资深前端' })

    await user.upload(
      fileInput,
      new File([titledJson], 'titled.json', { type: 'application/json' }),
    )

    expect(await screen.findByText(/已导入为新简历/)).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /2026 社招 · 资深前端/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /现有主简历/ })).toBeInTheDocument()
    const importedTitled = (await repository.list()).find((r) => r.title === '2026 社招 · 资深前端')
    expect(importedTitled?.document.header.name).toEqual([{ type: 'text', text: '林青' }])
    expect(importedTitled?.settings.brandColor).toBe('#2d5a4c')

    // 2. Import a legacy v1 JSON WITHOUT `title` -> falls back to paper name
    const legacyPayload = createDefaultWorkspaceData('2026-12-24T08:00:00.000Z')
    legacyPayload.draft.document.header.name = [{ type: 'text', text: '周明远' }]
    await user.upload(
      fileInput,
      new File([JSON.stringify(legacyPayload)], 'legacy-v1.json', { type: 'application/json' }),
    )
    expect(await screen.findByRole('link', { name: /周明远/ })).toBeInTheDocument()

    // 3. Reject invalid JSON and incompatible schemaVersion without affecting existing resumes
    const countBeforeInvalid = (await repository.list()).length
    expect(countBeforeInvalid).toBe(3)

    await user.upload(
      fileInput,
      new File(['{not valid json'], 'corrupt.json', { type: 'application/json' }),
    )
    expect(await screen.findByText(/不是有效的 JSON/)).toBeInTheDocument()
    expect(await repository.list()).toHaveLength(3)

    await user.upload(
      fileInput,
      new File([JSON.stringify({ ...legacyPayload, schemaVersion: 9 })], 'v9.json', {
        type: 'application/json',
      }),
    )
    expect(await screen.findByText(/版本不兼容/)).toBeInTheDocument()
    expect(await repository.list()).toHaveLength(3)

    // Existing record completely untouched
    expect((await repository.get('existing-1'))?.document.header.name).toEqual([
      { type: 'text', text: '原主人' },
    ])
  })

  it('imports JSON directly from the 0-resume empty state CTA and restores the list', async () => {
    const user = userEvent.setup()
    const now = createClock()

    const emptyRepo = createMemoryResumeRepository({
      initialRecords: [],
      initialized: true,
      now,
    })

    await renderFullApp({ repository: emptyRepo, initialPath: '/', now })
    expect(await screen.findByText(/还没有简历/)).toBeInTheDocument()

    // Both topbar and empty state provide 「导入 JSON 为新简历」
    const importButtons = screen.getAllByRole('button', { name: '导入 JSON 为新简历' })
    expect(importButtons.length).toBeGreaterThanOrEqual(2)

    const fileInput = screen.getByLabelText('选择要导入的 JSON 简历文件') as HTMLInputElement
    const payload = createDefaultWorkspaceData('2026-12-27T10:00:00.000Z')
    payload.draft.document.header.name = [{ type: 'text', text: '' }]

    await user.upload(
      fileInput,
      new File([JSON.stringify(payload)], '空态恢复版.json', { type: 'application/json' }),
    )

    // Falls back to filename stem when both JSON title and paper name are empty
    expect(await screen.findByRole('link', { name: /空态恢复版/ })).toBeInTheDocument()
    expect(screen.queryByText(/还没有简历/)).not.toBeInTheDocument()
  })

  it('exports title-bearing v1 JSON from editor and isolates overwrite-import and reset-template strictly to the active resume', async () => {
    const user = userEvent.setup()
    const now = createClock()
    const downloads: Array<{ filename: string; content: string }> = []

    const resumeA = createDefaultResumeRecord({
      id: 'iso-a',
      title: '字节前端 · 核心版',
      now: '2026-12-28T10:00:00.000Z',
    })
    resumeA.document.header.name = [{ type: 'text', text: '陈字节' }]
    resumeA.settings = { ...resumeA.settings, fontSize: 10.8, brandColor: '#1f4e79' }

    const resumeB = createDefaultResumeRecord({
      id: 'iso-b',
      title: '阿里后端 · 保留版',
      now: '2026-12-27T10:00:00.000Z',
    })
    resumeB.document.header.name = [{ type: 'text', text: '王阿里' }]
    resumeB.settings = { ...resumeB.settings, fontSize: 9.8, brandColor: '#3a5a40' }

    const repository = createMemoryResumeRepository({
      initialRecords: [resumeA, resumeB],
      now,
    })

    await renderFullApp({
      repository,
      initialPath: '/editor/iso-a',
      debounceMs: 5000,
      now,
      onDownloadFile: (filename, content) => {
        downloads.push({ filename, content })
      },
    })

    const paper = await screen.findByRole('article', { name: '可编辑简历' })
    expect(within(paper).getByLabelText('姓名').textContent).toBe('陈字节')

    // 1. Export JSON from editor -> filename reflects resume title and JSON includes schemaVersion: 1 + title
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '导出 JSON 备份' }))

    expect(downloads).toHaveLength(1)
    expect(downloads[0]!.filename).toMatch(/^字节前端-·-核心版-简历备份-\d{8}-\d{4}\.json$/)
    const exported = JSON.parse(downloads[0]!.content) as {
      schemaVersion: number
      title?: string
      draft: { document: { header: { name: Array<{ text: string }> } } }
    }
    expect(exported.schemaVersion).toBe(1)
    expect(exported.title).toBe('字节前端 · 核心版')
    expect(exported.draft.document.header.name[0]?.text).toBe('陈字节')

    // 2. Overwrite-import on Resume A (even with a title-bearing backup) affects ONLY Resume A's content/settings, preserves Resume A's title, and leaves Resume B untouched
    const replacement = createDefaultWorkspaceData('2026-12-28T11:00:00.000Z')
    replacement.draft.document.header.name = [{ type: 'text', text: '覆盖后的甲' }]
    replacement.draft.settings = { ...replacement.draft.settings, fontSize: 11.4 }

    const editorFileInput = screen.getByLabelText('选择 JSON 备份文件') as HTMLInputElement
    await user.upload(
      editorFileInput,
      new File([JSON.stringify({ ...replacement, title: '外部备份标题' })], 'replace-a.json', {
        type: 'application/json',
      }),
    )
    const importDialog = await screen.findByRole('dialog', { name: '导入 JSON 备份' })
    await user.click(within(importDialog).getByRole('button', { name: '确认导入' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(within(paper).getByLabelText('姓名').textContent).toBe('覆盖后的甲')
    expect((await repository.get('iso-a'))?.title).toBe('字节前端 · 核心版')
    expect((await repository.get('iso-b'))?.document.header.name).toEqual([
      { type: 'text', text: '王阿里' },
    ])
    expect((await repository.get('iso-b'))?.settings.fontSize).toBe(9.8)

    // 3. Reset template on Resume A resets ONLY Resume A's content, keeps Resume A's layout & title, leaves Resume B untouched
    await user.click(screen.getByRole('button', { name: '数据' }))
    await user.click(screen.getByRole('menuitem', { name: '还原原始模板' }))
    const resetDialog = await screen.findByRole('dialog', { name: '还原原始模板' })
    await user.click(within(resetDialog).getByRole('button', { name: '确认还原' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(within(paper).getByLabelText('姓名').textContent).toBe('林沐')
    const afterResetA = await repository.get('iso-a')
    expect(afterResetA?.title).toBe('字节前端 · 核心版')
    expect(afterResetA?.settings.fontSize).toBe(11.4)

    const afterResetB = await repository.get('iso-b')
    expect(afterResetB?.title).toBe('阿里后端 · 保留版')
    expect(afterResetB?.document.header.name).toEqual([{ type: 'text', text: '王阿里' }])
    expect(afterResetB?.settings.fontSize).toBe(9.8)
    expect(afterResetB?.settings.brandColor).toBe('#3a5a40')
  })
})
