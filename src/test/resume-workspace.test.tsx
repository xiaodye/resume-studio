import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { layoutSettingsSchema, workspaceStoreSchema } from '@/domain/resume-schema'
import { getRouter } from '@/router'
import {
  type StorageAdapter,
  WORKSPACE_STORAGE_KEY,
  createMemoryStorage,
} from '@/store/storage'

async function renderFullApp(
  storage: StorageAdapter = createMemoryStorage(),
  debounceMs = 350,
) {
  const router = getRouter({
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: {
      workspaceOptions: {
        storage,
        debounceMs,
      },
    },
  })
  await router.load()
  return render(<RouterProvider router={router} />)
}

function placeCaretAtEnd(element: HTMLElement) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

function setEditableText(element: HTMLElement, nextText: string) {
  element.textContent = nextText
  fireEvent.input(element)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ResumeWorkspaceApp - Slice 01 Editable A4 MVP', () => {
  it('mounts full TanStack Router app and renders A4 resume with fixed section order, skills bullets, and subproject dates', async () => {
    await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    expect(paper).toBeInTheDocument()

    // Header info
    expect(within(paper).getByText('林沐')).toBeInTheDocument()
    expect(within(paper).getByText(/产品运营 \/ 用户增长 \/ 策略运营/)).toBeInTheDocument()

    // Fixed section order: 个人信息 -> 教育背景 -> 技能栏 -> 工作/实习经历 -> 项目经历
    const sections = Array.from(paper.querySelectorAll(':scope > section[data-section]'))
    expect(sections.map((el) => el.getAttribute('data-section'))).toEqual([
      'education',
      'skills',
      'internships',
      'personal',
    ])

    // Skills rendered as a bullet list (ul > li)
    const skillsSection = sections[1]!
    const skillBullets = skillsSection.querySelectorAll('ul > li[contenteditable="true"]')
    expect(skillBullets.length).toBeGreaterThanOrEqual(2)

    // Work subprojects have independent right-aligned date columns
    const internshipsSection = sections[2]!
    const subprojectHeadings = internshipsSection.querySelectorAll('.project-heading')
    expect(subprojectHeadings.length).toBeGreaterThanOrEqual(2)
    for (const heading of subprojectHeadings) {
      expect(heading.querySelector('.date')).not.toBeNull()
    }

    // Personal project heading matches unified structure (title + role + date)
    const personalSection = sections[3]!
    const personalHeading = personalSection.querySelector('.personal-heading')
    expect(personalHeading).not.toBeNull()
    expect(personalHeading?.querySelector('.project-title')).not.toBeNull()
    expect(personalHeading?.querySelector('.project-role')).not.toBeNull()
    expect(personalHeading?.querySelector('.date')).not.toBeNull()
  })

  it('edits fields directly without losing caret/DOM identity and keeps empty fields clickable and re-editable', async () => {
    await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')
    const initialNodeRef = nameEl

    // Edit text in-place
    setEditableText(nameEl, '陈思远')
    expect(within(paper).getByLabelText('姓名')).toBe(initialNodeRef)
    expect(nameEl.textContent).toBe('陈思远')

    // Clear the field completely
    setEditableText(nameEl, '')
    fireEvent.blur(nameEl)

    // Empty field stays editable and marked with data-empty so CSS retains minimum clickable area
    expect(nameEl).toHaveAttribute('contenteditable', 'true')
    expect(nameEl).toHaveAttribute('data-empty', 'true')

    // Can re-enter and type again after clearing
    setEditableText(nameEl, '张明')
    expect(nameEl).not.toHaveAttribute('data-empty')
    expect(nameEl.textContent).toBe('张明')
  })

  it('inserts inline <br> on Enter without splitting blocks, prunes sentinel on typing, handles Enter inside <b>, and ignores IME Enter', async () => {
    await renderFullApp()

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const detailEl = within(paper).getByLabelText('教育详情')
    const educationEntry = detailEl.closest('.education-entry')!
    const initialParagraphCount = educationEntry.querySelectorAll('p').length

    // 1. IME composition Enter should NOT insert a <br>
    detailEl.focus()
    placeCaretAtEnd(detailEl)
    fireEvent.compositionStart(detailEl)
    fireEvent.keyDown(detailEl, { key: 'Enter', isComposing: true })
    expect(detailEl.querySelectorAll('br').length).toBe(0)
    fireEvent.compositionEnd(detailEl)

    // 2. Regular Enter at end of multiline field inserts <br> + sentinel, then typing prunes sentinel automatically
    placeCaretAtEnd(detailEl)
    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    act(() => {
      detailEl.dispatchEvent(enterEvent)
    })
    expect(enterEvent.defaultPrevented).toBe(true)

    const selection = window.getSelection()!
    const caretRange = selection.getRangeAt(0)
    const secondLine = document.createTextNode('荣誉奖项：校级一等奖学金')
    caretRange.insertNode(secondLine)
    fireEvent.input(detailEl)

    // Still a single <p> element, sentinel pruned cleanly, exactly one real <br>
    expect(educationEntry.querySelectorAll('p').length).toBe(initialParagraphCount)
    expect(detailEl.querySelectorAll('br').length).toBe(1)
    expect(detailEl.querySelector('br[data-sentinel="true"]')).toBeNull()

    // 3. Pressing Enter inside <b> followed by sibling text does NOT insert a stray sentinel
    const backgroundEl = within(paper).getAllByLabelText('项目背景')[0]!
    const boldLead = backgroundEl.querySelector('b')!
    const insideBoldRange = document.createRange()
    insideBoldRange.setStart(boldLead.firstChild!, boldLead.firstChild!.textContent!.length)
    insideBoldRange.collapse(true)
    selection.removeAllRanges()
    selection.addRange(insideBoldRange)

    const insideBoldEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      backgroundEl.dispatchEvent(insideBoldEnter)
    })
    expect(insideBoldEnter.defaultPrevented).toBe(true)
    expect(backgroundEl.querySelector('br[data-sentinel="true"]')).toBeNull()
    expect(backgroundEl.querySelectorAll('br').length).toBe(1)

    // 4. beforeinput insertParagraph is also converted to inline <br> without splitting
    placeCaretAtEnd(detailEl)
    const beforeInputEvent = new InputEvent('beforeinput', {
      inputType: 'insertParagraph',
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      detailEl.dispatchEvent(beforeInputEvent)
    })
    expect(beforeInputEvent.defaultPrevented).toBe(true)
    expect(educationEntry.querySelectorAll('p').length).toBe(initialParagraphCount)

    // 5. Single-line field blocks Enter completely
    const nameEl = within(paper).getByLabelText('姓名')
    nameEl.focus()
    placeCaretAtEnd(nameEl)
    const singleLineEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      nameEl.dispatchEvent(singleLineEnter)
    })
    expect(singleLineEnter.defaultPrevented).toBe(true)
    expect(nameEl.querySelectorAll('br').length).toBe(0)
  })

  it('debounces saves by 350ms, restores edited content and newlines after reload, and keeps fields editable', async () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()

    const { unmount } = await renderFullApp(storage, 350)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')
    const companyEl = within(paper).getAllByLabelText('公司名称')[0]!
    const detailEl = within(paper).getByLabelText('教育详情')

    // Edit name and a long company name
    setEditableText(nameEl, '陆星河')
    setEditableText(companyEl, '蒸汽记忆科技有限公司')

    // Insert a newline in education detail
    detailEl.innerHTML = 'GPA：3.9 / 4.0<br>主修计算机科学与技术'
    fireEvent.input(detailEl)

    // Before 350ms: saving indicator shown, nothing written to storage yet
    expect(screen.getByRole('status')).toHaveTextContent('保存中')
    expect(storage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull()

    // Advance 350ms: persisted to storage and validated by Zod schema
    act(() => {
      vi.advanceTimersByTime(350)
    })

    expect(screen.getByRole('status')).toHaveTextContent('已自动保存')
    const rawSaved = storage.getItem(WORKSPACE_STORAGE_KEY)
    expect(rawSaved).not.toBeNull()
    const parsedWorkspace = workspaceStoreSchema.parse(JSON.parse(rawSaved!))
    expect(parsedWorkspace.draft.document.header.name).toEqual([
      { type: 'text', text: '陆星河' },
    ])
    expect(parsedWorkspace.draft.document.sections.education.items[0]?.detail).toEqual([
      { type: 'text', text: 'GPA：3.9 / 4.0' },
      { type: 'break' },
      { type: 'text', text: '主修计算机科学与技术' },
    ])

    // Unmount and remount full router app to simulate page reload
    unmount()
    await renderFullApp(storage, 350)

    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    const reloadedName = within(reloadedPaper).getByLabelText('姓名')
    const reloadedCompany = within(reloadedPaper).getAllByLabelText('公司名称')[0]!
    const reloadedDetail = within(reloadedPaper).getByLabelText('教育详情')

    expect(reloadedName.textContent).toBe('陆星河')
    expect(reloadedCompany.textContent).toBe('蒸汽记忆科技有限公司')
    expect(reloadedDetail.querySelectorAll('br').length).toBe(1)
    expect(reloadedDetail.textContent).toBe('GPA：3.9 / 4.0主修计算机科学与技术')

    // Every restored field remains directly editable
    expect(reloadedName).toHaveAttribute('contenteditable', 'true')
    expect(reloadedDetail).toHaveAttribute('contenteditable', 'true')
    setEditableText(reloadedName, '陆星河（已更新）')
    expect(reloadedName.textContent).toBe('陆星河（已更新）')
  })

  it('flushes pending edits synchronously on pagehide before debounce completes', async () => {
    vi.useFakeTimers()
    const storage = createMemoryStorage()

    await renderFullApp(storage, 350)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')

    setEditableText(nameEl, '离页兜底测试')
    expect(storage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull()

    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })

    const saved = storage.getItem(WORKSPACE_STORAGE_KEY)
    expect(saved).not.toBeNull()
    expect(saved).toContain('离页兜底测试')
  })

  it('degrades gracefully with a clear notice when storage is unavailable or exceeds quota', async () => {
    vi.useFakeTimers()
    const failingStorage: StorageAdapter = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      },
    }

    await renderFullApp(failingStorage, 350)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const nameEl = within(paper).getByLabelText('姓名')

    setEditableText(nameEl, '配额超限测试')

    act(() => {
      vi.advanceTimersByTime(350)
    })

    expect(nameEl.textContent).toBe('配额超限测试')
    expect(screen.getByRole('status')).toHaveTextContent(/存储空间不足或不可用/)
  })

  it('falls back safely to the default template when stored JSON is corrupted and clamps layout settings accurately', async () => {
    const corruptedStorage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: '{"schemaVersion":1,"broken":true}',
    })

    await renderFullApp(corruptedStorage)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    expect(within(paper).getByText('林沐')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/格式异常/)

    // Verify layout settings schema falls back to defaults for null/empty/boolean instead of clamping to min
    const parsedSettings = layoutSettingsSchema.parse({
      fontSize: null,
      lineHeight: '',
      paraGap: false,
      marginX: 99,
      marginY: 1,
      brandColor: 'invalid',
      accentColor: '#123456',
      showPhoto: false,
    })
    expect(parsedSettings).toEqual({
      fontSize: 9.2,
      lineHeight: 1.23,
      paraGap: 1.3,
      marginX: 16,
      marginY: 5,
      brandColor: '#183e59',
      accentColor: '#123456',
      showPhoto: false,
    })
  })
})
