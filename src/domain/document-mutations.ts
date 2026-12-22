import {
  type ResumeDocument,
  type RichTextValue,
  type SubProject,
} from './resume-schema'

export type ExperienceSectionKey = 'internships' | 'personal'
export type SubProjectField = 'title' | 'scope' | 'date' | 'background'

function mapProjectsInExperience<T extends { id: string; projects: SubProject[] }>(
  items: T[],
  entryId: string,
  projectId: string,
  updater: (project: SubProject) => SubProject,
): T[] {
  return items.map((entry) =>
    entry.id === entryId
      ? {
          ...entry,
          projects: entry.projects.map((project) =>
            project.id === projectId ? updater(project) : project,
          ),
        }
      : entry,
  )
}

function updateExperienceSubProject(
  doc: ResumeDocument,
  sectionKey: ExperienceSectionKey,
  entryId: string,
  projectId: string,
  updater: (project: SubProject) => SubProject,
): ResumeDocument {
  if (sectionKey === 'internships') {
    return {
      ...doc,
      sections: {
        ...doc.sections,
        internships: {
          ...doc.sections.internships,
          items: mapProjectsInExperience(
            doc.sections.internships.items,
            entryId,
            projectId,
            updater,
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
        items: mapProjectsInExperience(
          doc.sections.personal.items,
          entryId,
          projectId,
          updater,
        ),
      },
    },
  }
}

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
