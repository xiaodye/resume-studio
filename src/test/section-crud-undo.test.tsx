import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import { createDefaultResumeRecord } from '@/domain/resume-record'
import { createMemoryResumeRepository } from '@/store/resume-repository'
import { createWorkspaceController } from '@/store/workspace-store'
import { renderEditorApp } from '@/test/render-app'

function getSelectTrigger(label: string): HTMLElement {
  // HeroUI Select renders a trigger button with aria-label and an internal hidden native select
  return screen.getByRole('button', { name: new RegExp(label) })
}

async function chooseHeroSelectOption(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  optionPattern: RegExp,
) {
  await user.click(getSelectTrigger(label))
  const listbox = await screen.findByRole('listbox')
  const option = within(listbox).getByRole('option', { name: optionPattern })
  await user.click(option)
}

describe('ResumeWorkspaceApp - Slice 03 Section Entry and Bullet CRUD + Undo', () => {
  it('manages education entries with HeroUI Select bidirectional sync, insert-before with focus, in-place undo, empty section hiding, and badge clearing', async () => {
    const user = userEvent.setup()
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const eduSection = paper.querySelector<HTMLElement>('section[data-section="education"]')!

    expect(getSelectTrigger('选择教育经历')).toHaveTextContent(/江城大学/)

    // Add education inserts BEFORE currently selected entry and focuses school name
    await user.click(screen.getByRole('button', { name: /增加教育经历/ }))
    const entriesAfterAdd = eduSection.querySelectorAll('.education-entry')
    expect(entriesAfterAdd.length).toBe(2)

    const newSchoolField = entriesAfterAdd[0]!.querySelector<HTMLElement>(
      '[data-field="school-name"]',
    )!
    expect(document.activeElement).toBe(newSchoolField)
    expect(entriesAfterAdd[1]!.textContent).toContain('江城大学')
    expect(getSelectTrigger('选择教育经历')).toHaveTextContent(/新学校名称/)

    // Clicking the second entry on paper syncs the HeroUI Select
    const originalSchool = entriesAfterAdd[1]!.querySelector<HTMLElement>(
      '[data-field="school-name"]',
    )!
    await user.click(originalSchool)
    expect(getSelectTrigger('选择教育经历')).toHaveTextContent(/江城大学/)

    // Selecting the first option via HeroUI Select switches selection back to 新学校名称
    await chooseHeroSelectOption(user, '选择教育经历', /新学校名称/)
    expect(getSelectTrigger('选择教育经历')).toHaveTextContent(/新学校名称/)

    // Switch back to 江城大学 and clear its school badge -> marked empty
    await chooseHeroSelectOption(user, '选择教育经历', /江城大学/)
    const badgeEl = entriesAfterAdd[1]!.querySelector<HTMLElement>('[data-field="school-badge"]')!
    badgeEl.textContent = ''
    fireEvent.input(badgeEl)
    fireEvent.blur(badgeEl)
    expect(badgeEl).toHaveAttribute('data-empty', 'true')

    // Delete both education entries -> section auto-hides with empty-section class
    const deleteEduBtn = screen.getByRole('button', { name: '删除教育经历' })
    await user.click(deleteEduBtn) // deletes index 1 (江城大学)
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
    expect(restoredEntries[1]!.textContent).toContain('江城大学')
    expect(restoreEduBtn).toBeDisabled()

    // Persist and verify reload keeps both education entries
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelectorAll('.education-entry').length).toBe(2)
  })

  it('manages internships, personal projects, and subprojects with bidirectional HeroUI Select sync, last-subproject recovery, LIFO undo, and reload persistence', async () => {
    const user = userEvent.setup()
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const internshipsSection = paper.querySelector<HTMLElement>(
      'section[data-section="internships"]',
    )!
    const personalSection = paper.querySelector<HTMLElement>('section[data-section="personal"]')!

    // Click second internship on paper -> syncs HeroUI Select
    const huaweiCompany = within(internshipsSection).getByText('华为')
    await user.click(huaweiCompany)
    expect(getSelectTrigger('选择实习经历')).toHaveTextContent(/华为/)

    // Switch back to 美团 via HeroUI Select
    await chooseHeroSelectOption(user, '选择实习经历', /美团/)
    expect(getSelectTrigger('选择实习经历')).toHaveTextContent(/美团/)

    // Add a new internship -> appends company bar + subproject with independent date, focuses company name
    await user.click(screen.getByRole('button', { name: /增加实习经历/ }))
    const internships = internshipsSection.querySelectorAll('.internship')
    expect(internships.length).toBe(3)
    const addedInternship = internships[2]!
    expect(document.activeElement).toBe(
      addedInternship.querySelector<HTMLElement>('[data-field="company-name"]'),
    )
    expect(addedInternship.querySelector('.project-heading .date')).not.toBeNull()

    // Deleting the ONLY subproject of an internship must NOT lock out adding a new subproject
    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(addedInternship.querySelectorAll('.project').length).toBe(0)
    const addSubBtn = screen.getByRole('button', { name: /增加当前经历的子项目/ })
    expect(addSubBtn).toBeEnabled()

    // Restoring that deleted subproject brings it back inside addedInternship
    const restoreBtn = screen.getByRole('button', { name: '撤销最近一次删除' })
    await user.click(restoreBtn)
    expect(addedInternship.querySelectorAll('.project').length).toBe(1)

    // Add a second subproject under active internship -> focuses new subproject title
    await user.click(addSubBtn)
    const addedSubprojects = addedInternship.querySelectorAll('.project')
    expect(addedSubprojects.length).toBe(2)
    expect(document.activeElement).toBe(
      addedSubprojects[1]!.querySelector<HTMLElement>('[data-field="project-title"]'),
    )

    // Delete all 3 internships -> internships section auto-hides
    const deleteInternshipBtn = screen.getByRole('button', { name: '删除实习经历' })
    await user.click(deleteInternshipBtn)
    await user.click(deleteInternshipBtn)
    await user.click(deleteInternshipBtn)
    expect(internshipsSection.querySelectorAll('.internship').length).toBe(0)
    expect(internshipsSection).toHaveClass('empty-section')

    // Add a new personal project -> focuses personal project title; clicking original personal project syncs dropdown
    await user.click(screen.getByRole('button', { name: /增加项目经历/ }))
    const personalItems = personalSection.querySelectorAll('.project-experience')
    expect(personalItems.length).toBe(2)
    expect(document.activeElement).toBe(
      personalItems[1]!.querySelector<HTMLElement>('[data-field="personal-title"]'),
    )

    await user.click(within(personalSection).getByText(/LiteRaftKV/))
    expect(getSelectTrigger('选择项目经历')).toHaveTextContent(/LiteRaftKV/)

    // Switch back to 新项目名称 and delete its sole subproject block -> deletes entire personal project entry
    await chooseHeroSelectOption(user, '选择项目经历', /新项目名称/)
    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(1)

    // Delete remaining personal project -> personal section auto-hides
    await user.click(screen.getByRole('button', { name: '删除项目经历' }))
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(0)
    expect(personalSection).toHaveClass('empty-section')

    // Undo restores in LIFO stack order: personal1 -> personal2 -> internship1
    await user.click(restoreBtn)
    expect(personalSection).not.toHaveClass('empty-section')
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(1)

    await user.click(restoreBtn)
    expect(personalSection.querySelectorAll('.project-experience').length).toBe(2)

    await user.click(restoreBtn)
    expect(internshipsSection).not.toHaveClass('empty-section')
    expect(internshipsSection.querySelectorAll('.internship').length).toBe(1)

    // Persist and verify reload preserves restored internships, subprojects, and personal projects
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelectorAll('.internship').length).toBe(1)
    expect(reloadedPaper.querySelectorAll('.project-experience').length).toBe(2)
  })

  it('manages project and skill bullets with highlight, summary, auto-focus, in-place undo, cross-experience dropdown sync, and parent-deleted undo protection', async () => {
    const user = userEvent.setup()
    const { repository, unmount } = await renderEditorApp({ debounceMs: 10 })

    const paper = screen.getByRole('article', { name: '可编辑简历' })
    const skillsSection = paper.querySelector<HTMLElement>('section[data-section="skills"]')!
    const firstProject = paper.querySelector<HTMLElement>(
      '.project[data-project="meituan-log-engine"]',
    )!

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
    expect(screen.getByText(/已选第 2 条.*分布式查询优化/)).toBeInTheDocument()

    // 2. Add bullet appends at end of project and focuses it
    await user.click(addBulletBtn)
    const afterAddProjectBullets = firstProject.querySelectorAll<HTMLElement>('ul > li')
    expect(afterAddProjectBullets.length).toBe(4)
    expect(document.activeElement).toBe(afterAddProjectBullets[3])

    // 3. Delete second bullet, switch to Huawei, then restore -> restores at index 1 and re-syncs dropdown to 美团
    await user.click(afterAddProjectBullets[1]!)
    await user.click(deleteBulletBtn)
    expect(firstProject.querySelectorAll('ul > li').length).toBe(3)

    await user.click(within(paper).getByText('华为'))
    expect(getSelectTrigger('选择实习经历')).toHaveTextContent(/华为/)

    await user.click(restoreBulletBtn)
    const afterRestoreBullets = firstProject.querySelectorAll<HTMLElement>('ul > li')
    expect(afterRestoreBullets.length).toBe(4)
    expect(afterRestoreBullets[1]!.textContent).toBe(secondBulletText)
    expect(getSelectTrigger('选择实习经历')).toHaveTextContent(/美团/)

    // 4. Skills section bullets: click, add, delete, and restore to original index
    const skillBullets = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    const firstSkillText = skillBullets[0]!.textContent ?? ''
    await user.click(skillBullets[0]!)
    expect(skillsSection).toHaveClass('selected')
    expect(skillBullets[0]).toHaveClass('selected')
    expect(screen.getByText(/已选第 1 条/)).toBeInTheDocument()

    await user.click(addBulletBtn)
    const afterAddSkills = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    expect(afterAddSkills.length).toBe(5)
    expect(document.activeElement).toBe(afterAddSkills[4])

    await user.click(afterAddSkills[0]!)
    await user.click(deleteBulletBtn)
    expect(skillsSection.querySelectorAll('ul > li').length).toBe(4)

    await user.click(restoreBulletBtn)
    const restoredSkills = skillsSection.querySelectorAll<HTMLElement>('ul > li')
    expect(restoredSkills.length).toBe(5)
    expect(restoredSkills[0]!.textContent).toBe(firstSkillText)

    // 5. Undo protection: delete a bullet from a subproject, then delete that subproject -> restoreBullet disabled with hint
    const targetBullet = firstProject.querySelectorAll<HTMLElement>('ul > li')[0]!
    const targetBulletText = targetBullet.textContent ?? ''
    await user.click(targetBullet)
    await user.click(deleteBulletBtn)
    expect(restoreBulletBtn).toBeEnabled()

    await user.click(screen.getByRole('button', { name: '删除当前子项目' }))
    expect(paper.querySelector('.project[data-project="meituan-log-engine"]')).toBeNull()
    expect(restoreBulletBtn).toBeDisabled()
    expect(screen.getByText(/请先恢复.*再恢复要点/)).toBeInTheDocument()

    // Restore the deleted subproject -> restoreBullet re-enables and restores the bullet in place
    await user.click(screen.getByRole('button', { name: '撤销最近一次删除' }))
    const restoredProject = paper.querySelector<HTMLElement>(
      '.project[data-project="meituan-log-engine"]',
    )!
    expect(restoredProject).not.toBeNull()
    expect(restoreBulletBtn).toBeEnabled()

    await user.click(restoreBulletBtn)
    expect(restoredProject.querySelectorAll('ul > li')[0]!.textContent).toBe(targetBulletText)

    // 6. Persist and verify reload preserves newly added skill & project bullets
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    unmount()

    await renderEditorApp({ repository })
    const reloadedPaper = screen.getByRole('article', { name: '可编辑简历' })
    expect(reloadedPaper.querySelectorAll('section[data-section="skills"] ul > li').length).toBe(5)
    expect(
      reloadedPaper.querySelectorAll('.project[data-project="meituan-log-engine"] ul > li').length,
    ).toBe(4)
  })

  it('clears all per-domain undo stacks when loading a different workspace snapshot', async () => {
    const repository = createMemoryResumeRepository()
    const record = createDefaultResumeRecord()
    await repository.save(record)
    const controller = createWorkspaceController({ record, repository })

    controller.deleteSelectedEducation()
    controller.deleteSelectedSubProject()
    controller.selectBullet({ kind: 'skills' }, 'skill-1')
    controller.deleteSelectedBullet()

    expect(controller.store.state.educationUndoStack.length).toBe(1)
    expect(controller.store.state.experienceUndoStack.length).toBe(1)
    expect(controller.store.state.bulletUndoStack.length).toBe(1)

    await controller.importWorkspace(createDefaultWorkspaceData())

    expect(controller.store.state.educationUndoStack.length).toBe(0)
    expect(controller.store.state.experienceUndoStack.length).toBe(0)
    expect(controller.store.state.bulletUndoStack.length).toBe(0)
    expect(controller.store.state.textUndoStack.length).toBe(0)
    controller.dispose()
  })
})
