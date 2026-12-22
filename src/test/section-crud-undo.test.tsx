import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderFullApp } from '@/test/render-app'

describe('ResumeWorkspaceApp - Slice 03 Section Entry and Bullet CRUD + Undo', () => {
  it('manages education entries with bidirectional selection, insert-before with focus, in-place undo, empty section hiding, and badge clearing', async () => {
    const user = userEvent.setup()
    const { storage, unmount } = await renderFullApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const eduSection = paper.querySelector<HTMLElement>('section[data-section="education"]')!
    const eduSelect = screen.getByLabelText('选择教育经历') as HTMLSelectElement

    expect(eduSelect.options.length).toBe(1)
    expect(eduSelect.options[0]?.textContent).toContain('示例大学')

    // Add education inserts BEFORE currently selected entry and focuses school name
    await user.click(screen.getByRole('button', { name: /增加教育经历/ }))
    const entriesAfterAdd = eduSection.querySelectorAll('.education-entry')
    expect(entriesAfterAdd.length).toBe(2)
    expect(eduSelect.options.length).toBe(2)

    const newSchoolField = entriesAfterAdd[0]!.querySelector<HTMLElement>('[data-field="school-name"]')!
    expect(document.activeElement).toBe(newSchoolField)
    expect(entriesAfterAdd[1]!.textContent).toContain('示例大学')

    // Clicking the second entry on paper syncs the dropdown
    const originalSchool = entriesAfterAdd[1]!.querySelector<HTMLElement>('[data-field="school-name"]')!
    await user.click(originalSchool)
    expect(eduSelect.selectedIndex).toBe(1)

    // Clear school badge -> marked empty and preserved
    const badgeEl = entriesAfterAdd[1]!.querySelector<HTMLElement>('[data-field="school-badge"]')!
    badgeEl.textContent = ''
    fireEvent.input(badgeEl)
    fireEvent.blur(badgeEl)
    expect(badgeEl).toHaveAttribute('data-empty', 'true')

    // Delete both education entries -> section auto-hides with empty-section class
    const deleteEduBtn = screen.getByRole('button', { name: '删除教育经历' })
    await user.click(deleteEduBtn) // deletes index 1 (示例大学)
    expect(eduSection.querySelectorAll('.education-entry').length).toBe(1)

    await user.click(deleteEduBtn) // deletes remaining entry
    expect(eduSection.querySelectorAll('.education-entry').length).toBe(0)
    expect(eduSection).toHaveClass('empty-section')
    expect(deleteEduBtn).toBeDisabled()

    // Undo restores in LIFO stack order to original positions and reveals section immediately
    const restoreEduBtn = screen.getByRole('button', { name: '撤销删除教育经历' })
    expect(restoreEduBtn).toBeEnabled()
    await user.click(restoreEduBtn)
    expect(eduSection).not.toHaveClass('empty-section')
    expect(eduSection.querySelectorAll('.education-entry').length).toBe(1)

    await user.click(restoreEduBtn)
    const restoredEntries = eduSection.querySelectorAll('.education-entry')
    expect(restoredEntries.length).toBe(2)
    expect(restoredEntries[1]!.textContent).toContain('示例大学')
    expect(restoreEduBtn).toBeDisabled()

    // Persist and verify reload keeps both education entries
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderFullApp({ storage })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelectorAll('.education-entry').length).toBe(2)
  })

  it('manages internships, personal projects, and subprojects with bidirectional selection, LIFO undo, and empty section hiding', async () => {
    const user = userEvent.setup()
    await renderFullApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const internshipsSection = paper.querySelector<HTMLElement>('section[data-section="internships"]')!
    const personalSection = paper.querySelector<HTMLElement>('section[data-section="personal"]')!
    const internshipSelect = screen.getByLabelText('选择实习经历') as HTMLSelectElement
    const personalSelect = screen.getByLabelText('选择项目经历') as HTMLSelectElement

    expect(internshipSelect.options.length).toBe(2)
    expect(personalSelect.options.length).toBe(1)

    // Click second internship on paper -> syncs internship dropdown
    const alibabaCompany = within(internshipsSection).getByText('阿里巴巴')
    await user.click(alibabaCompany)
    expect(internshipSelect.selectedIndex).toBe(1)

    // Add a new internship -> appends company bar + subproject with independent date, focuses company name
    await user.click(screen.getByRole('button', { name: /增加实习经历/ }))
    expect(internshipSelect.options.length).toBe(3)
    const internships = internshipsSection.querySelectorAll('.internship')
    const addedInternship = internships[internships.length - 1]!
    expect(document.activeElement).toBe(
      addedInternship.querySelector<HTMLElement>('[data-field="company-name"]'),
    )
    expect(addedInternship.querySelector('.project-heading .date')).not.toBeNull()

    // Add subproject under active internship -> focuses new subproject title
    await user.click(screen.getByRole('button', { name: /增加当前经历的子项目/ }))
    const addedSubprojects = addedInternship.querySelectorAll('.project')
    expect(addedSubprojects.length).toBe(2)
    expect(document.activeElement).toBe(
      addedSubprojects[1]!.querySelector<HTMLElement>('[data-field="project-title"]'),
    )

    // Delete active subproject -> leaves 1 subproject
    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(addedInternship.querySelectorAll('.project').length).toBe(1)

    // Delete all 3 internships -> internships section auto-hides
    const deleteInternshipBtn = screen.getByRole('button', { name: '删除实习经历' })
    await user.click(deleteInternshipBtn)
    await user.click(deleteInternshipBtn)
    await user.click(deleteInternshipBtn)
    expect(internshipsSection.querySelectorAll('.internship').length).toBe(0)
    expect(internshipsSection).toHaveClass('empty-section')

    // Add a new personal project -> focuses personal project title
    await user.click(screen.getByRole('button', { name: /增加项目经历/ }))
    expect(personalSelect.options.length).toBe(2)
    const personalItems = personalSection.querySelectorAll('.project-experience')
    expect(document.activeElement).toBe(
      personalItems[1]!.querySelector<HTMLElement>('[data-field="personal-title"]'),
    )

    // Deleting the sole subproject block of a personal project deletes the entire personal project entry
    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(1)

    // Delete remaining personal project -> personal section auto-hides
    await user.click(screen.getByRole('button', { name: '删除项目经历' }))
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(0)
    expect(personalSection).toHaveClass('empty-section')

    // Undo restores in LIFO stack order: personal1 -> personal2 -> 3 internships -> subproject
    const restoreBtn = screen.getByRole('button', { name: '撤销最近一次删除' })
    await user.click(restoreBtn)
    expect(personalSection).not.toHaveClass('empty-section')
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(1)

    await user.click(restoreBtn)
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(2)

    await user.click(restoreBtn)
    expect(internshipsSection).not.toHaveClass('empty-section')
    expect(internshipsSection.querySelectorAll('.internship').length).toBe(1)
  })

  it('manages project and skill bullets with highlight, summary, auto-focus, in-place undo, and parent-deleted undo protection', async () => {
    const user = userEvent.setup()
    const { storage, unmount } = await renderFullApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const skillsSection = paper.querySelector<HTMLElement>('section[data-section="skills"]')!
    const firstProject = paper.querySelector<HTMLElement>('.project[data-project="tencent-new-user"]')!

    const deleteBulletBtn = screen.getByRole('button', { name: '删除当前要点' })
    const restoreBulletBtn = screen.getByRole('button', { name: '撤销删除要点' })
    const addBulletBtn = screen.getByRole('button', { name: /新增要点/ })

    // 1. Click second bullet in first project -> highlights bullet & shows index + summary
    const projectBullets = firstProject.querySelectorAll<HTMLElement>('ul > li')
    const secondBulletText = projectBullets[1]!.textContent ?? ''
    await user.click(projectBullets[1]!)

    expect(projectBullets[1]).toHaveClass('selected')
    expect(firstProject).toHaveClass('selected')
    expect(deleteBulletBtn).toBeEnabled()
    expect(screen.getByText(/已选第 2 条.*方案推进/)).toBeInTheDocument()

    // 2. Add bullet appends at end of project and focuses it
    await user.click(addBulletBtn)
    const afterAddProjectBullets = firstProject.querySelectorAll<HTMLElement>('ul > li')
    expect(afterAddProjectBullets.length).toBe(4)
    expect(document.activeElement).toBe(afterAddProjectBullets[3])

    // 3. Delete second bullet and restore to exact original index (1)
    await user.click(afterAddProjectBullets[1]!)
    await user.click(deleteBulletBtn)
    expect(firstProject.querySelectorAll('ul > li').length).toBe(3)
    expect(restoreBulletBtn).toBeEnabled()

    await user.click(restoreBulletBtn)
    const afterRestoreBullets = firstProject.querySelectorAll<HTMLElement>('ul > li')
    expect(afterRestoreBullets.length).toBe(4)
    expect(afterRestoreBullets[1]!.textContent).toBe(secondBulletText)

    // 4. Skills section bullets: click, add, delete, and restore to original index
    const skillBullets = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    const firstSkillText = skillBullets[0]!.textContent ?? ''
    await user.click(skillBullets[0]!)
    expect(skillsSection).toHaveClass('selected')
    expect(skillBullets[0]).toHaveClass('selected')
    expect(screen.getByText(/已选第 1 条/)).toBeInTheDocument()

    await user.click(addBulletBtn)
    const afterAddSkills = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    expect(afterAddSkills.length).toBe(3)
    expect(document.activeElement).toBe(afterAddSkills[2])

    await user.click(afterAddSkills[0]!)
    await user.click(deleteBulletBtn)
    expect(skillsSection.querySelectorAll('ul > li').length).toBe(2)

    await user.click(restoreBulletBtn)
    const restoredSkills = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    expect(restoredSkills.length).toBe(3)
    expect(restoredSkills[0]!.textContent).toBe(firstSkillText)

    // 5. Undo protection: delete a bullet from a subproject, then delete that subproject -> restoreBullet disabled with hint
    const targetBullet = firstProject.querySelectorAll<HTMLElement>('ul > li')[0]!
    const targetBulletText = targetBullet.textContent ?? ''
    await user.click(targetBullet)
    await user.click(deleteBulletBtn)
    expect(restoreBulletBtn).toBeEnabled()

    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(paper.querySelector('.project[data-project="tencent-new-user"]')).toBeNull()
    expect(restoreBulletBtn).toBeDisabled()
    expect(screen.getByText(/请先恢复.*再恢复要点/)).toBeInTheDocument()

    // Restore the deleted subproject -> restoreBullet re-enables and restores the bullet in place
    await user.click(screen.getByRole('button', { name: '撤销最近一次删除' }))
    const restoredProject = paper.querySelector<HTMLElement>('.project[data-project="tencent-new-user"]')!
    expect(restoredProject).not.toBeNull()
    expect(restoreBulletBtn).toBeEnabled()

    await user.click(restoreBulletBtn)
    expect(restoredProject.querySelectorAll('ul > li')[0]!.textContent).toBe(targetBulletText)

    // 6. Persist and verify reload preserves newly added skill & project bullets
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderFullApp({ storage })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelectorAll('section[data-section="skills"] ul > li').length).toBe(3)
    expect(
      reloadedPaper.querySelectorAll('.project[data-project="tencent-new-user"] ul > li').length,
    ).toBe(4)
  })
})
