import {
  type BulletHost,
  type ExperienceSectionKey,
  type ProjectRef,
  findExperienceEntry,
  findSubProject,
  getBulletsForHost,
  hasBulletHost,
} from '@/domain/document-mutations'
import { type ResumeDocument } from '@/domain/resume-schema'

export interface SelectedExperienceRef {
  section: ExperienceSectionKey
  entryId: string
}

export interface SelectedBulletRef {
  host: BulletHost
  bulletId: string
}

export interface WorkspaceSelection {
  educationId: string | null
  internshipId: string | null
  personalId: string | null
  activeExperience: SelectedExperienceRef | null
  activeProject: ProjectRef | null
  bulletHost: BulletHost | null
  bullet: SelectedBulletRef | null
}

export function applyExperienceSelection(
  prev: WorkspaceSelection,
  section: ExperienceSectionKey,
  entryId: string,
  firstProjectId: string | null,
): WorkspaceSelection {
  const activeProject: ProjectRef | null = firstProjectId
    ? { section, entryId, projectId: firstProjectId }
    : null
  return {
    ...prev,
    internshipId: section === 'internships' ? entryId : prev.internshipId,
    personalId: section === 'personal' ? entryId : prev.personalId,
    activeExperience: { section, entryId },
    activeProject,
    bulletHost: activeProject ? { kind: 'project', ...activeProject } : null,
    bullet: null,
  }
}

export function createInitialSelection(doc: ResumeDocument): WorkspaceSelection {
  const firstEdu = doc.sections.education.items[0]?.id ?? null
  const firstIntern = doc.sections.internships.items[0] ?? null
  const firstPersonal = doc.sections.personal.items[0] ?? null

  const base: WorkspaceSelection = {
    educationId: firstEdu,
    internshipId: firstIntern?.id ?? null,
    personalId: firstPersonal?.id ?? null,
    activeExperience: null,
    activeProject: null,
    bulletHost: { kind: 'skills' },
    bullet: null,
  }

  if (firstIntern) {
    return applyExperienceSelection(
      base,
      'internships',
      firstIntern.id,
      firstIntern.projects[0]?.id ?? null,
    )
  }
  if (firstPersonal) {
    return applyExperienceSelection(
      base,
      'personal',
      firstPersonal.id,
      firstPersonal.projects[0]?.id ?? null,
    )
  }
  return base
}

export function reconcileSelection(
  doc: ResumeDocument,
  current: WorkspaceSelection,
): WorkspaceSelection {
  const eduItems = doc.sections.education.items
  const educationId =
    current.educationId && eduItems.some((item) => item.id === current.educationId)
      ? current.educationId
      : (eduItems[0]?.id ?? null)

  const internItems = doc.sections.internships.items
  const internshipId =
    current.internshipId && internItems.some((item) => item.id === current.internshipId)
      ? current.internshipId
      : (internItems[0]?.id ?? null)

  const personalItems = doc.sections.personal.items
  const personalId =
    current.personalId && personalItems.some((item) => item.id === current.personalId)
      ? current.personalId
      : (personalItems[0]?.id ?? null)

  let activeExperience = current.activeExperience
  if (
    activeExperience &&
    !findExperienceEntry(doc, activeExperience.section, activeExperience.entryId)
  ) {
    activeExperience = null
  }
  if (!activeExperience) {
    if (internshipId) {
      activeExperience = { section: 'internships', entryId: internshipId }
    } else if (personalId) {
      activeExperience = { section: 'personal', entryId: personalId }
    }
  }

  let activeProject = current.activeProject
  if (activeProject && !findSubProject(doc, activeProject)) {
    activeProject = null
  }
  if (!activeProject && activeExperience) {
    const entry = findExperienceEntry(doc, activeExperience.section, activeExperience.entryId)
    const firstProj = entry?.projects[0]
    if (firstProj) {
      activeProject = {
        section: activeExperience.section,
        entryId: activeExperience.entryId,
        projectId: firstProj.id,
      }
    }
  }

  // Keep bulletHost synchronized: if an experience is active without subprojects,
  // leave bulletHost as null rather than hijacking into skills mode (which would disable adding subprojects).
  let bulletHost = current.bulletHost
  if (bulletHost && !hasBulletHost(doc, bulletHost)) {
    bulletHost = activeProject ? { kind: 'project', ...activeProject } : null
  }
  if (!bulletHost && activeProject) {
    bulletHost = { kind: 'project', ...activeProject }
  }
  if (!bulletHost && !activeExperience) {
    bulletHost = { kind: 'skills' }
  }

  let bullet = current.bullet
  if (bullet) {
    const list = getBulletsForHost(doc, bullet.host)
    if (!list.some((item) => item.id === bullet!.bulletId)) {
      bullet = null
    }
  }

  return {
    educationId,
    internshipId,
    personalId,
    activeExperience,
    activeProject,
    bulletHost,
    bullet,
  }
}
