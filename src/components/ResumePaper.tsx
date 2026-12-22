import { type CSSProperties } from 'react'

import { InlineRichText } from '@/components/InlineRichText'
import {
  type LayoutSettings,
  type ResumeDocument,
  type RichTextValue,
} from '@/domain/resume-schema'

export interface ResumePaperProps {
  document: ResumeDocument
  settings: LayoutSettings
  revision: number
  onMutateDocument: (updater: (doc: ResumeDocument) => ResumeDocument) => void
}

function toPaperCssVars(settings: LayoutSettings): CSSProperties {
  return {
    '--brand': settings.brandColor,
    '--accent': settings.accentColor,
    '--body-size': `${settings.fontSize}pt`,
    '--leading': String(settings.lineHeight),
    '--para-gap': `${settings.paraGap}pt`,
    '--margin-x': `${settings.marginX}mm`,
    '--margin-y': `${settings.marginY}mm`,
  } as CSSProperties
}

export function ResumePaper({
  document,
  settings,
  revision,
  onMutateDocument,
}: ResumePaperProps) {
  const { header, sections } = document

  const updateHeaderField = (field: 'name' | 'target', next: RichTextValue) => {
    onMutateDocument((doc) => ({
      ...doc,
      header: {
        ...doc.header,
        [field]: next,
      },
    }))
  }

  const updateContactLine = (id: string, next: RichTextValue) => {
    onMutateDocument((doc) => ({
      ...doc,
      header: {
        ...doc.header,
        contacts: doc.header.contacts.map((line) =>
          line.id === id ? { ...line, content: next } : line,
        ),
      },
    }))
  }

  const updateSectionTitle = (
    sectionKey: keyof ResumeDocument['sections'],
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => ({
      ...doc,
      sections: {
        ...doc.sections,
        [sectionKey]: {
          ...doc.sections[sectionKey],
          title: next,
        },
      },
    }))
  }

  const updateEducationField = (
    id: string,
    field: 'school' | 'badge' | 'major' | 'date' | 'detail',
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => ({
      ...doc,
      sections: {
        ...doc.sections,
        education: {
          ...doc.sections.education,
          items: doc.sections.education.items.map((item) =>
            item.id === id ? { ...item, [field]: next } : item,
          ),
        },
      },
    }))
  }

  const updateSkillBullet = (id: string, next: RichTextValue) => {
    onMutateDocument((doc) => ({
      ...doc,
      sections: {
        ...doc.sections,
        skills: {
          ...doc.sections.skills,
          items: doc.sections.skills.items.map((item) =>
            item.id === id ? { ...item, content: next } : item,
          ),
        },
      },
    }))
  }

  const updateInternshipField = (
    id: string,
    field: 'company' | 'role' | 'date',
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => ({
      ...doc,
      sections: {
        ...doc.sections,
        internships: {
          ...doc.sections.internships,
          items: doc.sections.internships.items.map((item) =>
            item.id === id ? { ...item, [field]: next } : item,
          ),
        },
      },
    }))
  }

  const updateSubProjectField = (
    sectionKey: 'internships' | 'personal',
    entryId: string,
    projectId: string,
    field: 'title' | 'scope' | 'date' | 'background',
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => {
      if (sectionKey === 'internships') {
        return {
          ...doc,
          sections: {
            ...doc.sections,
            internships: {
              ...doc.sections.internships,
              items: doc.sections.internships.items.map((entry) =>
                entry.id === entryId
                  ? {
                      ...entry,
                      projects: entry.projects.map((project) =>
                        project.id === projectId ? { ...project, [field]: next } : project,
                      ),
                    }
                  : entry,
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
              entry.id === entryId
                ? {
                    ...entry,
                    projects: entry.projects.map((project) =>
                      project.id === projectId ? { ...project, [field]: next } : project,
                    ),
                  }
                : entry,
            ),
          },
        },
      }
    })
  }

  const updateProjectBullet = (
    sectionKey: 'internships' | 'personal',
    entryId: string,
    projectId: string,
    bulletId: string,
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => {
      if (sectionKey === 'internships') {
        return {
          ...doc,
          sections: {
            ...doc.sections,
            internships: {
              ...doc.sections.internships,
              items: doc.sections.internships.items.map((entry) =>
                entry.id === entryId
                  ? {
                      ...entry,
                      projects: entry.projects.map((project) =>
                        project.id === projectId
                          ? {
                              ...project,
                              bullets: project.bullets.map((bullet) =>
                                bullet.id === bulletId ? { ...bullet, content: next } : bullet,
                              ),
                            }
                          : project,
                      ),
                    }
                  : entry,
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
              entry.id === entryId
                ? {
                    ...entry,
                    projects: entry.projects.map((project) =>
                      project.id === projectId
                        ? {
                            ...project,
                            bullets: project.bullets.map((bullet) =>
                              bullet.id === bulletId ? { ...bullet, content: next } : bullet,
                            ),
                          }
                        : project,
                    ),
                  }
                : entry,
            ),
          },
        },
      }
    })
  }

  const updatePersonalField = (
    id: string,
    field: 'title' | 'role' | 'date',
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => ({
      ...doc,
      sections: {
        ...doc.sections,
        personal: {
          ...doc.sections.personal,
          items: doc.sections.personal.items.map((item) =>
            item.id === id ? { ...item, [field]: next } : item,
          ),
        },
      },
    }))
  }

  const paperClassName = settings.showPhoto ? 'resume-paper' : 'resume-paper hide-photo'

  return (
    <article
      id="resume"
      className={paperClassName}
      style={toPaperCssVars(settings)}
      aria-label="可编辑简历"
    >
      {/* 1. 个人信息 */}
      <header className="resume-header">
        <div className="resume-header-main">
          <InlineRichText
            as="h1"
            className="person-name"
            ariaLabel="姓名"
            dataField="person-name"
            value={header.name}
            revision={revision}
            onChange={(next) => updateHeaderField('name', next)}
          />
          <InlineRichText
            as="p"
            className="resume-target"
            ariaLabel="求职意向"
            dataField="resume-target"
            value={header.target}
            revision={revision}
            multiline
            onChange={(next) => updateHeaderField('target', next)}
          />
          <div className="contacts">
            {header.contacts.map((line, index) => (
              <InlineRichText
                key={line.id}
                as="div"
                className="contact-line"
                ariaLabel={index === 0 ? '联系方式' : `联系方式 ${index + 1}`}
                dataField="contact-line"
                value={line.content}
                revision={revision}
                onChange={(next) => updateContactLine(line.id, next)}
              />
            ))}
          </div>
        </div>
      </header>

      {/* 2. 教育背景 */}
      <section
        data-section="education"
        className={sections.education.items.length === 0 ? 'empty-section' : undefined}
      >
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="教育背景标题"
          dataField="section-title"
          value={sections.education.title}
          revision={revision}
          onChange={(next) => updateSectionTitle('education', next)}
        />
        {sections.education.items.map((entry) => (
          <div key={entry.id} className="education-entry" data-education={entry.id}>
            <div className="education-main">
              <div className="school-line">
                <InlineRichText
                  as="span"
                  className="school-name"
                  ariaLabel="学校名称"
                  dataField="school-name"
                  value={entry.school}
                  revision={revision}
                  onChange={(next) => updateEducationField(entry.id, 'school', next)}
                />
                <InlineRichText
                  as="span"
                  className="school-badge"
                  ariaLabel="学校标签"
                  dataField="school-badge"
                  value={entry.badge}
                  revision={revision}
                  onChange={(next) => updateEducationField(entry.id, 'badge', next)}
                />
              </div>
              <InlineRichText
                as="span"
                className="school-major"
                ariaLabel="专业与学历"
                dataField="school-major"
                value={entry.major}
                revision={revision}
                onChange={(next) => updateEducationField(entry.id, 'major', next)}
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="就读时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onChange={(next) => updateEducationField(entry.id, 'date', next)}
              />
            </div>
            <InlineRichText
              as="p"
              className="education-detail"
              ariaLabel="教育详情"
              dataField="education-detail"
              value={entry.detail}
              revision={revision}
              multiline
              onChange={(next) => updateEducationField(entry.id, 'detail', next)}
            />
          </div>
        ))}
      </section>

      {/* 3. 技能栏 */}
      <section data-section="skills">
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="技能栏标题"
          dataField="section-title"
          value={sections.skills.title}
          revision={revision}
          onChange={(next) => updateSectionTitle('skills', next)}
        />
        <ul>
          {sections.skills.items.map((skill, index) => (
            <InlineRichText
              key={skill.id}
              as="li"
              ariaLabel={`技能要点 ${index + 1}`}
              dataField="skill-bullet"
              value={skill.content}
              revision={revision}
              multiline
              onChange={(next) => updateSkillBullet(skill.id, next)}
            />
          ))}
        </ul>
      </section>

      {/* 4. 工作 / 实习经历 */}
      <section
        data-section="internships"
        className={sections.internships.items.length === 0 ? 'empty-section' : undefined}
      >
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="实习经历标题"
          dataField="section-title"
          value={sections.internships.title}
          revision={revision}
          onChange={(next) => updateSectionTitle('internships', next)}
        />
        {sections.internships.items.map((entry) => (
          <div key={entry.id} className="internship" data-internship={entry.id}>
            <div className={entry.logo ? 'company-bar' : 'company-bar no-logo'}>
              <InlineRichText
                as="span"
                className="company-name"
                ariaLabel="公司名称"
                dataField="company-name"
                value={entry.company}
                revision={revision}
                onChange={(next) => updateInternshipField(entry.id, 'company', next)}
              />
              <InlineRichText
                as="span"
                className="company-role"
                ariaLabel="岗位与部门"
                dataField="company-role"
                value={entry.role}
                revision={revision}
                onChange={(next) => updateInternshipField(entry.id, 'role', next)}
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="经历时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onChange={(next) => updateInternshipField(entry.id, 'date', next)}
              />
            </div>

            {entry.projects.map((project) => (
              <section key={project.id} className="project" data-project={project.id}>
                <div className="project-heading">
                  <InlineRichText
                    as="span"
                    className="project-title"
                    ariaLabel="子项目名称"
                    dataField="project-title"
                    value={project.title}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('internships', entry.id, project.id, 'title', next)
                    }
                  />
                  <InlineRichText
                    as="span"
                    className="project-scope"
                    ariaLabel="子项目职责"
                    dataField="project-scope"
                    value={project.scope}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('internships', entry.id, project.id, 'scope', next)
                    }
                  />
                  <InlineRichText
                    as="span"
                    className="date"
                    ariaLabel="子项目时间"
                    dataField="project-date"
                    value={project.date}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('internships', entry.id, project.id, 'date', next)
                    }
                  />
                </div>
                <InlineRichText
                  as="p"
                  className="project-background"
                  ariaLabel="项目背景"
                  dataField="project-background"
                  value={project.background}
                  revision={revision}
                  multiline
                  onChange={(next) =>
                    updateSubProjectField('internships', entry.id, project.id, 'background', next)
                  }
                />
                <ul>
                  {project.bullets.map((bullet, bulletIndex) => (
                    <InlineRichText
                      key={bullet.id}
                      as="li"
                      ariaLabel={`项目要点 ${bulletIndex + 1}`}
                      dataField="project-bullet"
                      value={bullet.content}
                      revision={revision}
                      multiline
                      onChange={(next) =>
                        updateProjectBullet(
                          'internships',
                          entry.id,
                          project.id,
                          bullet.id,
                          next,
                        )
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ))}
      </section>

      {/* 5. 项目经历 */}
      <section
        data-section="personal"
        className={sections.personal.items.length === 0 ? 'empty-section' : undefined}
      >
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="项目经历标题"
          dataField="section-title"
          value={sections.personal.title}
          revision={revision}
          onChange={(next) => updateSectionTitle('personal', next)}
        />
        {sections.personal.items.map((entry) => (
          <div key={entry.id} className="project-experience" data-personal={entry.id}>
            <div className={entry.logo ? 'personal-heading' : 'personal-heading no-logo'}>
              <InlineRichText
                as="span"
                className="project-title"
                ariaLabel="项目名称"
                dataField="personal-title"
                value={entry.title}
                revision={revision}
                onChange={(next) => updatePersonalField(entry.id, 'title', next)}
              />
              <InlineRichText
                as="span"
                className="project-role"
                ariaLabel="项目职责"
                dataField="project-role"
                value={entry.role}
                revision={revision}
                onChange={(next) => updatePersonalField(entry.id, 'role', next)}
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="项目时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onChange={(next) => updatePersonalField(entry.id, 'date', next)}
              />
            </div>

            {entry.projects.map((project, projectIndex) => (
              <section
                key={project.id}
                className={projectIndex === 0 ? 'project project-summary' : 'project'}
                data-project={project.id}
              >
                <div className="project-heading">
                  <InlineRichText
                    as="span"
                    className="project-title"
                    ariaLabel="子项目名称"
                    dataField="project-title"
                    value={project.title}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('personal', entry.id, project.id, 'title', next)
                    }
                  />
                  <InlineRichText
                    as="span"
                    className="project-scope"
                    ariaLabel="子项目职责"
                    dataField="project-scope"
                    value={project.scope}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('personal', entry.id, project.id, 'scope', next)
                    }
                  />
                  <InlineRichText
                    as="span"
                    className="date"
                    ariaLabel="子项目时间"
                    dataField="project-date"
                    value={project.date}
                    revision={revision}
                    onChange={(next) =>
                      updateSubProjectField('personal', entry.id, project.id, 'date', next)
                    }
                  />
                </div>
                <InlineRichText
                  as="p"
                  className="project-background"
                  ariaLabel="项目背景"
                  dataField="project-background"
                  value={project.background}
                  revision={revision}
                  multiline
                  onChange={(next) =>
                    updateSubProjectField('personal', entry.id, project.id, 'background', next)
                  }
                />
                <ul>
                  {project.bullets.map((bullet, bulletIndex) => (
                    <InlineRichText
                      key={bullet.id}
                      as="li"
                      ariaLabel={`个人项目要点 ${bulletIndex + 1}`}
                      dataField="project-bullet"
                      value={bullet.content}
                      revision={revision}
                      multiline
                      onChange={(next) =>
                        updateProjectBullet('personal', entry.id, project.id, bullet.id, next)
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ))}
      </section>
    </article>
  )
}
