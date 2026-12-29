import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { BUILTIN_LOGOS } from '@/assets/logo-catalog'
import { computeProportionalSize } from '@/media/image-processor'
import { renderEditorApp } from '@/test/render-app'

const FAKE_RESIZED_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function makeFile(name: string, type: string, sizeBytes = 1024): File {
  const buffer = new Uint8Array(Math.min(sizeBytes, 64))
  const file = new File([buffer], name, { type })
  if (sizeBytes > buffer.byteLength) {
    Object.defineProperty(file, 'size', { value: sizeBytes })
  }
  return file
}

describe('ResumeWorkspaceApp - Slice 04 Company Logos and Portrait Photo', () => {
  it('ships all 34 built-in company/platform logos with bilingual keywords and valid image data, and computes proportional resize bounds accurately', () => {
    expect(BUILTIN_LOGOS).toHaveLength(34)
    for (const item of BUILTIN_LOGOS) {
      expect(item.key.length).toBeGreaterThan(0)
      expect(item.name.length).toBeGreaterThan(0)
      expect(item.keywords.length).toBeGreaterThan(0)
      expect(item.dataUrl.startsWith('data:image/')).toBe(true)
    }

    // Proportional scaling preserves aspect ratio and never upscales small images
    expect(computeProportionalSize(1024, 512, 256)).toEqual({ width: 256, height: 128 })
    expect(computeProportionalSize(900, 1440, 720)).toEqual({ width: 450, height: 720 })
    expect(computeProportionalSize(120, 80, 256)).toEqual({ width: 120, height: 80 })
  })

  it('searches and replaces logos via modal (opened from paper click, keyboard, or sidebar), handles empty search, deletes logo into compact layout, and persists across reload', async () => {
    const user = userEvent.setup()
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })

    // 1. Click paper logo slot for Meituan -> opens HeroUI Logo modal with Meituan selected
    const meituanSlot = within(paper).getByRole('button', { name: /替换.*美团.*Logo/ })
    await user.click(meituanSlot)

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/34/)).toBeInTheDocument()
    const meituanCard = within(dialog).getByRole('button', { name: '美团' })
    expect(meituanCard).toHaveAttribute('aria-pressed', 'true')

    // 2. Search with no match -> displays upload prompt
    const searchInput = within(dialog).getByLabelText(/搜索公司/)
    await user.type(searchInput, '不存在的公司XYZ')
    expect(within(dialog).getByText(/未找到匹配/)).toBeInTheDocument()

    // 3. Search by English keyword (ByteDance) -> filters and replaces logo
    await user.clear(searchInput)
    await user.type(searchInput, 'ByteDance')
    const byteCard = within(dialog).getByRole('button', { name: '字节跳动' })
    await user.click(byteCard)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    // First internship company bar now displays 字节跳动 logo
    const firstCompanyBar = paper.querySelector<HTMLElement>('.internship .company-bar')!
    expect(firstCompanyBar).not.toHaveClass('no-logo')
    expect(firstCompanyBar.querySelector<HTMLImageElement>('img.company-logo')?.alt).toBe(
      '字节跳动',
    )

    // 4. Open modal via keyboard Space on personal project logo slot
    const personalLogoSlot = within(paper).getByRole('button', { name: /替换.*LiteRaftKV.*Logo/ })
    personalLogoSlot.focus()
    fireEvent.keyDown(personalLogoSlot, { key: ' ' })
    const keyboardDialog = await screen.findByRole('dialog')
    await user.type(within(keyboardDialog).getByLabelText(/搜索公司/), '阿里云')
    await user.click(within(keyboardDialog).getByRole('button', { name: '阿里云' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(paper.querySelector<HTMLImageElement>('.personal-heading img.company-logo')?.alt).toBe(
      '阿里云',
    )

    // 5. Editing company name dynamically updates the sidebar Logo target dropdown label
    const firstCompanyName = firstCompanyBar.querySelector<HTMLElement>(
      '[data-field="company-name"]',
    )!
    firstCompanyName.textContent = '蒸汽记忆科技有限公司'
    fireEvent.input(firstCompanyName)

    await user.click(screen.getByRole('button', { name: /选择 Logo 所在公司或平台/ }))
    const logoListbox = await screen.findByRole('listbox')
    await user.click(within(logoListbox).getByRole('option', { name: /蒸汽记忆科技有限公司/ }))

    const removeLogoBtn = screen.getByRole('button', { name: '删除 Logo' })
    expect(removeLogoBtn).toBeEnabled()
    await user.click(removeLogoBtn)
    expect(firstCompanyBar).toHaveClass('no-logo')
    expect(firstCompanyBar.querySelector('.logo-slot')).toBeNull()
    expect(removeLogoBtn).toBeDisabled()

    // 6. Persist and reload -> deleted logo stays no-logo and Aliyun logo stays replaced
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelector('.internship .company-bar')).toHaveClass('no-logo')
    expect(
      reloadedPaper.querySelector<HTMLImageElement>('.personal-heading img.company-logo')?.alt,
    ).toBe('阿里云')
  })

  it('validates custom logo upload MIME/size and resizes to 256px before storing', async () => {
    const user = userEvent.setup()
    const encodeImage = vi.fn(async (_file: File, _maxSide: number) => FAKE_RESIZED_PNG)
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10, encodeImage })

    await user.click(screen.getByRole('button', { name: /选择 \/ 替换/ }))
    const dialog = await screen.findByRole('dialog')
    const fileInput = within(dialog).getByLabelText('上传自定义 Logo') as HTMLInputElement

    // 1. Reject unsupported file type
    fireEvent.change(fileInput, {
      target: { files: [makeFile('bad.gif', 'image/gif', 1024)] },
    })
    expect(await within(dialog).findByText(/JPG、PNG 或 WebP/)).toBeInTheDocument()
    expect(encodeImage).not.toHaveBeenCalled()

    // 2. Reject oversized (> 4 MB) file
    fireEvent.change(fileInput, {
      target: { files: [makeFile('huge.png', 'image/png', 5 * 1024 * 1024)] },
    })
    expect(await within(dialog).findByText(/4 MB/)).toBeInTheDocument()
    expect(encodeImage).not.toHaveBeenCalled()

    // Closing and reopening the modal resets search query and upload error state
    const modalSearchInput = within(dialog).getByLabelText(/搜索公司/) as HTMLInputElement
    await user.type(modalSearchInput, '不存在的查询')
    expect(modalSearchInput.value).toBe('不存在的查询')
    await user.click(within(dialog).getByRole('button', { name: '关闭' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    await user.click(screen.getByRole('button', { name: /选择 \/ 替换/ }))
    const freshDialog = await screen.findByRole('dialog')
    expect((within(freshDialog).getByLabelText(/搜索公司/) as HTMLInputElement).value).toBe('')
    expect(within(freshDialog).queryByRole('alert')).toBeNull()
    const freshFileInput = within(freshDialog).getByLabelText('上传自定义 Logo') as HTMLInputElement

    // 3. Accept valid PNG -> invokes encoder with maxSide=256 and applies custom logo
    const validLogo = makeFile('steam-memory.png', 'image/png', 50 * 1024)
    fireEvent.change(freshFileInput, { target: { files: [validLogo] } })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(encodeImage).toHaveBeenCalledWith(validLogo, 256)

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const img = paper.querySelector<HTMLImageElement>('.internship .company-bar img.company-logo')!
    expect(img.src).toBe(FAKE_RESIZED_PNG)

    // Reopening the modal displays the current custom logo selected indicator
    await user.click(screen.getByRole('button', { name: /选择 \/ 替换/ }))
    const reopenedDialog = await screen.findByRole('dialog')
    expect(within(reopenedDialog).getByText(/当前已选：自定义 Logo/)).toBeInTheDocument()
    await user.click(within(reopenedDialog).getByRole('button', { name: '关闭' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    // Persists across reload
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository, encodeImage })
    const reloadedImg = screen
      .getByRole('article', { name: '可编辑简历' })
      .querySelector<HTMLImageElement>('.internship .company-bar img.company-logo')!
    expect(reloadedImg.src).toBe(FAKE_RESIZED_PNG)
  })

  it('toggles portrait photo visibility, validates and uploads 720px photo (auto-enabling switch), deletes photo, and persists across reload', async () => {
    const user = userEvent.setup()
    const encodeImage = vi.fn(async (_file: File, _maxSide: number) => FAKE_RESIZED_PNG)
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10, encodeImage })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const photoSwitch = screen.getByRole('switch', { name: /显示证件照/ })
    const deletePhotoBtn = screen.getByRole('button', { name: '删除照片' })

    // 1. Default hidden
    expect(photoSwitch).not.toBeChecked()
    expect(paper).toHaveClass('hide-photo')
    expect(deletePhotoBtn).toBeDisabled()

    // 2. Toggle switch ON -> shows empty dashed placeholder
    await user.click(photoSwitch)
    expect(photoSwitch).toBeChecked()
    expect(paper).not.toHaveClass('hide-photo')
    expect(within(paper).getByText('照片位置')).toBeInTheDocument()

    // Toggle back OFF before upload to confirm upload auto-enables switch
    await user.click(photoSwitch)
    expect(photoSwitch).not.toBeChecked()
    expect(paper).toHaveClass('hide-photo')

    // 3. Reject invalid photo type & oversized photo
    const photoInput = screen.getByLabelText('上传证件照文件') as HTMLInputElement
    fireEvent.change(photoInput, {
      target: { files: [makeFile('doc.pdf', 'application/pdf', 1024)] },
    })
    expect(await screen.findByText(/JPG、PNG 或 WebP/)).toBeInTheDocument()

    fireEvent.change(photoInput, {
      target: { files: [makeFile('big.jpg', 'image/jpeg', 6 * 1024 * 1024)] },
    })
    expect(await screen.findByText(/4 MB/)).toBeInTheDocument()
    expect(encodeImage).not.toHaveBeenCalled()

    // 4. Upload valid photo -> encodes at 720px, renders portrait, auto-enables switch
    const validPhoto = makeFile('avatar.webp', 'image/webp', 120 * 1024)
    fireEvent.change(photoInput, { target: { files: [validPhoto] } })

    await waitFor(() => {
      expect(photoSwitch).toBeChecked()
    })
    expect(encodeImage).toHaveBeenCalledWith(validPhoto, 720)
    expect(paper).not.toHaveClass('hide-photo')
    expect(within(paper).getByAltText('个人照片')).toHaveAttribute('src', FAKE_RESIZED_PNG)
    expect(deletePhotoBtn).toBeEnabled()

    // 5. Persist and reload -> photo and showPhoto=true restored
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository, encodeImage })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper).not.toHaveClass('hide-photo')
    expect(within(reloadedPaper).getByAltText('个人照片')).toHaveAttribute('src', FAKE_RESIZED_PNG)
    expect(screen.getByRole('switch', { name: /显示证件照/ })).toBeChecked()

    // 6. Delete photo -> clears photo and hides portrait area
    await user.click(screen.getByRole('button', { name: '删除照片' }))
    expect(reloadedPaper).toHaveClass('hide-photo')
    expect(screen.getByRole('switch', { name: /显示证件照/ })).not.toBeChecked()
    expect(screen.getByRole('button', { name: '删除照片' })).toBeDisabled()
  })
})
