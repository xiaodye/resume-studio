import {
  type BulletItem,
  type EducationEntry,
  type InternshipEntry,
  type PersonalProjectEntry,
  type ResumeDocument,
  type RichTextValue,
  type SubProject,
} from './resume-schema'

export type ExperienceSectionKey = 'internships' | 'personal'
export type SubProjectField = 'title' | 'scope' | 'date' | 'background'

export type BulletHost =
  | { kind: 'skills' }
  | {
      kind: 'project'
      section: ExperienceSectionKey
      entryId: string
      projectId: string
    }

export function isSameBulletHost(a: BulletHost | null, b: BulletHost | null): boolean {
  if (!a || !b) return false
  if (a.kind !== b.kind) return false
  if (a.kind === 'skills' && b.kind === 'skills') return true
  if (a.kind === 'project' && b.kind === 'project') {
    return a.section === b.section && a.entryId === b.entryId && a.projectId === b.projectId
  }
  return false
}

function insertAtIndex<T>(items: T[], item: T, index: number): T[] {
  const clamped = Math.max(0, Math.min(index, items.length))
  return [...items.slice(0, clamped), item, ...items.slice(clamped)]
}

function mapExperienceItems<T extends { id: string }>(
  items: T[],
  entryId: string,
  updater: (entry: T) => T,
): T[] {
  return items.map((entry) => (entry.id === entryId ? updater(entry) : entry))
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
          items: mapExperienceItems(doc.sections.internships.items, entryId, (entry) => ({
            ...entry,
            projects: updater(entry.projects),
          })),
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
        items: mapExperienceItems(doc.sections.personal.items, entryId, (entry) => ({
          ...entry,
          projects: updater(entry.projects),
        })),
      },
    },
  }
}

function updateExperienceSubProject(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
  updater: (project: SubProject) => SubProject,
): ResumeDocument {
  return updateExperienceEntry(doc, sectionKey, entryId, (projects) =>
    projects.map((project) => (project.id === projectId ? updater(project) : project)),
  )
}

export function findSubProject(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
): SubProject | null {
  const entries =
    sectionKey === 'internships'
      ? doc.sections.internships.items
      : doc.sections.personal.items
  const entry = entries.find((item) => item.id === entryId)
  if (!entry) return null
  return entry.projects.find((project) => project.id === projectId) ?? null
}

export function hasBulletHost(doc: ResumeDocument, host: BulletHost): boolean {
  if (host.kind === 'skills') return true
  return findSubProject(doc, host.section, host.entryId, host.projectId) !== null
}

export function getBulletsForHost(doc: ResumeDocument, host: BulletHost): BulletItem[] {
  if (host.kind === 'skills') return doc.sections.skills.items
  return findSubProject(doc, host.section, host.entryId, host.projectId)?.bullets ?? []
}

// --- Inline field mutations ---

export function setHeaderField(
  doc: ResumeDocument,
  field: 'name' | 'target',
  next: RichTextValue,
): ResumeDocument {
  return {
    ...doc,
    header: {
      ...doc.header,
      [field]: next,
    },
  }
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
      [sectionKey]: {
        ...doc.sections[sectionKey],
        title: next,
      },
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
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
  field: SubProjectField,
  next: RichTextValue,
): ResumeDocument {
  return updateExperienceSubProject(doc, sectionKey, entryId, projectId, (project) => ({
    ...project,
    [field]: next,
  }))
}

export function setProjectBullet(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
  bulletId: string,
  next: RichTextValue,
): ResumeDocument {
  return updateExperienceSubProject(doc, sectionKey, entryId, projectId, (project) => ({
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

export function removeEducationEntry(
  doc: ResumeDocument,
  educationId: string,
): { nextDoc: ResumeDocument; removed: { entry: EducationEntry; index: number } | null } {
  const index = doc.sections.education.items.findIndex((item) => item.id === educationId)
  if (index === -1) return { nextDoc: doc, removed: null }
  const entry = doc.sections.education.items[index]!
  return {
    nextDoc: {
      ...doc,
      sections: {
        ...doc.sections,
        education: {
          ...doc.sections.education,
          items: doc.sections.education.items.filter((item) => item.id !== educationId),
        },
      },
    },
    removed: { entry, index },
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

export function removeInternshipEntry(
  doc: ResumeDocument,
  internshipId: string,
): { nextDoc: ResumeDocument; removed: { entry: InternshipEntry; index: number } | null } {
  const index = doc.sections.internships.items.findIndex((item) => item.id === internshipId)
  if (index === -1) return { nextDoc: doc, removed: null }
  const entry = doc.sections.internships.items[index]!
  return {
    nextDoc: {
      ...doc,
      sections: {
        ...doc.sections,
        internships: {
          ...doc.sections.internships,
          items: doc.sections.internships.items.filter((item) => item.id !== internshipId),
        },
      },
    },
    removed: { entry, index },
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

export function removePersonalEntry(
  doc: ResumeDocument,
  personalId: string,
): { nextDoc: ResumeDocument; removed: { entry: PersonalProjectEntry; index: number } | null } {
  const index = doc.sections.personal.items.findIndex((item) => item.id === personalId)
  if (index === -1) return { nextDoc: doc, removed: null }
  const entry = doc.sections.personal.items[index]!
  return {
    nextDoc: {
      ...doc,
      sections: {
        ...doc.sections,
        personal: {
          ...doc.sections.personal,
          items: doc.sections.personal.items.filter((item) => item.id !== personalId),
        },
      },
    },
    removed: { entry, index },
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
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
): { nextDoc: ResumeDocument; removed: { project: SubProject; index: number } | null } {
  const entries =
    sectionKey === 'internships'
      ? doc.sections.internships.items
      : doc.sections.personal.items
  const entry = entries.find((item) => item.id === entryId)
  if (!entry) return { nextDoc: doc, removed: null }
  const index = entry.projects.findIndex((project) => project.id === projectId)
  if (index === -1) return { nextDoc: doc, removed: null }
  const project = entry.projects[index]!

  return {
    nextDoc: updateExperienceEntry(doc, sectionKey, entryId, (projects) =>
      projects.filter((item) => item.id !== projectId),
    ),
    removed: { project, index },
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

  return updateExperienceSubProject(doc, host.section, host.entryId, host.projectId, (project) => ({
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
  const index = list.findIndex((item) => item.id === bulletId)
  if (index === -1) return { nextDoc: doc, removed: null }
  const bullet = list[index]!

  if (host.kind === 'skills') {
    return {
      nextDoc: {
        ...doc,
        sections: {
          ...doc.sections,
          skills: {
            ...doc.sections.skills,
            items: doc.sections.skills.items.filter((item) => item.id !== bulletId),
          },
        },
      },
      removed: { bullet, index },
    }
  }

  return {
    nextDoc: updateExperienceSubProject(
      doc,
      host.section,
      host.entryId,
      host.projectId,
      (project) => ({
        ...project,
        bullets: project.bullets.filter((item) => item.id !== bulletId),
      }),
    ),
    removed: { bullet, index },
  }
}
