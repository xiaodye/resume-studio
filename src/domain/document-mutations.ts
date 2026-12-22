import {
  type BulletItem,
  type EducationEntry,
  type InternshipEntry,
  type LogoAsset,
  type PersonalProjectEntry,
  type ResumeDocument,
  type RichTextValue,
  type SubProject,
} from './resume-schema'

export type ExperienceSectionKey = 'internships' | 'personal'
export type SubProjectField = 'title' | 'scope' | 'date' | 'background'

export interface ProjectRef {
  section: ExperienceSectionKey
  entryId: string
  projectId: string
}

export type BulletHost =
  | { kind: 'skills' }
  | ({ kind: 'project' } & ProjectRef)

export function isSameBulletHost(a: BulletHost | null, b: BulletHost | null): boolean {
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'skills' && b.kind === 'skills') return true
  if (a.kind === 'project' && b.kind === 'project') {
    return a.section === b.section && a.entryId === b.entryId && a.projectId === b.projectId
  }
  return false
}

export function getExperienceItems(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
): Array<InternshipEntry | PersonalProjectEntry> {
  return sectionKey === 'internships'
    ? doc.sections.internships.items
    : doc.sections.personal.items
}

function insertAtIndex<T>(items: T[], item: T, index: number): T[] {
  const clamped = Math.max(0, Math.min(index, items.length))
  return [...items.slice(0, clamped), item, ...items.slice(clamped)]
}

function removeById<T extends { id: string }>(
  items: T[],
  id: string,
): { nextItems: T[]; removed: { entry: T; index: number } | null } {
  const index = items.findIndex((item) => item.id === id)
  if (index === -1) return { nextItems: items, removed: null }
  return {
    nextItems: items.filter((item) => item.id !== id),
    removed: { entry: items[index]!, index },
  }
}

function updateExperienceEntry(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  updater: (projects: SubProject[]) => SubProject[],
): ResumeDocument {
  if (sectionKey === 'internships') {
    return {
      ...doc,
      sections: {
        ...doc.sections,
        internships: {
          ...doc.sections.internships,
          items: doc.sections.internships.items.map((entry) =>
            entry.id === entryId ? { ...entry, projects: updater(entry.projects) } : entry,
          ),
        },
      },
    }
  }

  return {
    ...doc,
    sections: {
      ...doc.sections,
      personal: {
        ...doc.sections.personal,
        items: doc.sections.personal.items.map((entry) =>
          entry.id === entryId ? { ...entry, projects: updater(entry.projects) } : entry,
        ),
      },
    },
  }
}

function updateExperienceSubProject(
  doc: ResumeDocument,
  ref: ProjectRef,
  updater: (project: SubProject) => SubProject,
): ResumeDocument {
  return updateExperienceEntry(doc, ref.section, ref.entryId, (projects) =>
    projects.map((project) => (project.id === ref.projectId ? updater(project) : project)),
  )
}

export function findExperienceEntry(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
): InternshipEntry | PersonalProjectEntry | null {
  return getExperienceItems(doc, sectionKey).find((item) => item.id === entryId) ?? null
}

export function findSubProject(doc: ResumeDocument, ref: ProjectRef): SubProject | null {
  const entry = findExperienceEntry(doc, ref.section, ref.entryId)
  return entry?.projects.find((project) => project.id === ref.projectId) ?? null
}

export function hasBulletHost(doc: ResumeDocument, host: BulletHost): boolean {
  if (host.kind === 'skills') return true
  return findSubProject(doc, host) !== null
}

export function getBulletsForHost(doc: ResumeDocument, host: BulletHost): BulletItem[] {
  if (host.kind === 'skills') return doc.sections.skills.items
  return findSubProject(doc, host)?.bullets ?? []
}

// --- Inline field mutations ---

export function setHeaderField(
  doc: ResumeDocument,
  field: 'name' | 'target',
  next: RichTextValue,
): ResumeDocument {
  return { ...doc, header: { ...doc.header, [field]: next } }
}

export function setContactLine(
  doc: ResumeDocument,
  contactId: string,
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    header: {
      ...doc.header,
      contacts: doc.header.contacts.map((line) =>
        line.id === contactId ? { ...line, content: next } : line,
      ),
    },
  }
}

export function setSectionTitle(
  doc: ResumeDocument,
  sectionKey: keyof ResumeDocument['sections'],
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      [sectionKey]: { ...doc.sections[sectionKey], title: next },
    },
  }
}

export function setEducationField(
  doc: ResumeDocument,
  educationId: string,
  field: 'school' | 'badge' | 'major' | 'date' | 'detail',
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      education: {
        ...doc.sections.education,
        items: doc.sections.education.items.map((item) =>
          item.id === educationId ? { ...item, [field]: next } : item,
        ),
      },
    },
  }
}

export function setSkillBullet(
  doc: ResumeDocument,
  skillId: string,
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      skills: {
        ...doc.sections.skills,
        items: doc.sections.skills.items.map((item) =>
          item.id === skillId ? { ...item, content: next } : item,
        ),
      },
    },
  }
}

export function setInternshipField(
  doc: ResumeDocument,
  internshipId: string,
  field: 'company' | 'role' | 'date',
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      internships: {
        ...doc.sections.internships,
        items: doc.sections.internships.items.map((item) =>
          item.id === internshipId ? { ...item, [field]: next } : item,
        ),
      },
    },
  }
}

export function setPersonalField(
  doc: ResumeDocument,
  personalId: string,
  field: 'title' | 'role' | 'date',
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      personal: {
        ...doc.sections.personal,
        items: doc.sections.personal.items.map((item) =>
          item.id === personalId ? { ...item, [field]: next } : item,
        ),
      },
    },
  }
}

export function setSubProjectField(
  doc: ResumeDocument,
  ref: ProjectRef,
  field: SubProjectField,
  next: RichTextValue,
): ResumeDocument {
  return updateExperienceSubProject(doc, ref, (project) => ({ ...project, [field]: next }))
}

export function setProjectBullet(
  doc: ResumeDocument,
  ref: ProjectRef,
  bulletId: string,
  next: RichTextValue,
): ResumeDocument {
  return updateExperienceSubProject(doc, ref, (project) => ({
    ...project,
    bullets: project.bullets.map((bullet) =>
      bullet.id === bulletId ? { ...bullet, content: next } : bullet,
    ),
  }))
}

// --- Structural CRUD mutations ---

export function insertEducationEntry(
  doc: ResumeDocument,
  entry: EducationEntry,
  index: number,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      education: {
        ...doc.sections.education,
        items: insertAtIndex(doc.sections.education.items, entry, index),
      },
    },
  }
}

export function removeEducationEntry(doc: ResumeDocument, educationId: string) {
  const { nextItems, removed } = removeById(doc.sections.education.items, educationId)
  return {
    nextDoc: removed
      ? { ...doc, sections: { ...doc.sections, education: { ...doc.sections.education, items: nextItems } } }
      : doc,
    removed,
  }
}

export function insertInternshipEntry(
  doc: ResumeDocument,
  entry: InternshipEntry,
  index: number,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      internships: {
        ...doc.sections.internships,
        items: insertAtIndex(doc.sections.internships.items, entry, index),
      },
    },
  }
}

export function removeInternshipEntry(doc: ResumeDocument, internshipId: string) {
  const { nextItems, removed } = removeById(doc.sections.internships.items, internshipId)
  return {
    nextDoc: removed
      ? {
          ...doc,
          sections: { ...doc.sections, internships: { ...doc.sections.internships, items: nextItems } },
        }
      : doc,
    removed,
  }
}

export function insertPersonalEntry(
  doc: ResumeDocument,
  entry: PersonalProjectEntry,
  index: number,
): ResumeDocument {
  return {
    ...doc,
    sections: {
      ...doc.sections,
      personal: {
        ...doc.sections.personal,
        items: insertAtIndex(doc.sections.personal.items, entry, index),
      },
    },
  }
}

export function removePersonalEntry(doc: ResumeDocument, personalId: string) {
  const { nextItems, removed } = removeById(doc.sections.personal.items, personalId)
  return {
    nextDoc: removed
      ? { ...doc, sections: { ...doc.sections, personal: { ...doc.sections.personal, items: nextItems } } }
      : doc,
    removed,
  }
}

export function insertSubProject(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  project: SubProject,
  index: number,
): ResumeDocument {
  return updateExperienceEntry(doc, sectionKey, entryId, (projects) =>
    insertAtIndex(projects, project, index),
  )
}

export function removeSubProject(
  doc: ResumeDocument,
  ref: ProjectRef,
): { nextDoc: ResumeDocument; removed: { project: SubProject; index: number } | null } {
  const entry = findExperienceEntry(doc, ref.section, ref.entryId)
  if (!entry) return { nextDoc: doc, removed: null }
  const { nextItems, removed } = removeById(entry.projects, ref.projectId)
  if (!removed) return { nextDoc: doc, removed: null }
  return {
    nextDoc: updateExperienceEntry(doc, ref.section, ref.entryId, () => nextItems),
    removed: { project: removed.entry, index: removed.index },
  }
}

export function insertBullet(
  doc: ResumeDocument,
  host: BulletHost,
  bullet: BulletItem,
  index: number,
): ResumeDocument {
  if (host.kind === 'skills') {
    return {
      ...doc,
      sections: {
        ...doc.sections,
        skills: {
          ...doc.sections.skills,
          items: insertAtIndex(doc.sections.skills.items, bullet, index),
        },
      },
    }
  }

  return updateExperienceSubProject(doc, host, (project) => ({
    ...project,
    bullets: insertAtIndex(project.bullets, bullet, index),
  }))
}

export function removeBullet(
  doc: ResumeDocument,
  host: BulletHost,
  bulletId: string,
): { nextDoc: ResumeDocument; removed: { bullet: BulletItem; index: number } | null } {
  const list = getBulletsForHost(doc, host)
  const { nextItems, removed } = removeById(list, bulletId)
  if (!removed) return { nextDoc: doc, removed: null }

  if (host.kind === 'skills') {
    return {
      nextDoc: {
        ...doc,
        sections: { ...doc.sections, skills: { ...doc.sections.skills, items: nextItems } },
      },
      removed: { bullet: removed.entry, index: removed.index },
    }
  }

  return {
    nextDoc: updateExperienceSubProject(doc, host, (project) => ({
      ...project,
      bullets: nextItems,
    })),
    removed: { bullet: removed.entry, index: removed.index },
  }
}

// --- Logo & portrait photo mutations ---

export function setExperienceLogo(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  logo: LogoAsset,
): ResumeDocument {
  if (sectionKey === 'internships') {
    return {
      ...doc,
      sections: {
        ...doc.sections,
        internships: {
          ...doc.sections.internships,
          items: doc.sections.internships.items.map((item) =>
            item.id === entryId ? { ...item, logo } : item,
          ),
        },
      },
    }
  }

  return {
    ...doc,
    sections: {
      ...doc.sections,
      personal: {
        ...doc.sections.personal,
        items: doc.sections.personal.items.map((item) =>
          item.id === entryId ? { ...item, logo } : item,
        ),
      },
    },
  }
}

export function setPortraitPhoto(
  doc: ResumeDocument,
  photoDataUrl: string | null,
): ResumeDocument {
  return {
    ...doc,
    header: {
      ...doc.header,
      photoDataUrl,
    },
  }
}
