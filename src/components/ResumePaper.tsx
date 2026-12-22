import { type CSSProperties, useEffect, useRef } from 'react'

import { InlineRichText } from '@/components/InlineRichText'
import {
  type BulletHost,
  type ExperienceSectionKey,
  type SubProjectField,
  isSameBulletHost,
  setContactLine,
  setEducationField,
  setHeaderField,
  setInternshipField,
  setPersonalField,
  setProjectBullet,
  setSectionTitle,
  setSkillBullet,
  setSubProjectField,
} from '@/domain/document-mutations'
import {
  type LayoutSettings,
  type ResumeDocument,
  type RichTextValue,
  type SubProject,
} from '@/domain/resume-schema'
import {
  type PendingFocusRequest,
  type WorkspaceSelection,
} from '@/store/workspace-store'

export interface ResumePaperProps {
  document: ResumeDocument
  settings: LayoutSettings
  revision: number
  selection: WorkspaceSelection
  pendingFocus: PendingFocusRequest | null
  onMutateDocument: (updater: (doc: ResumeDocument) => ResumeDocument) => void
  onSelectEducation: (educationId: string) => void
  onSelectExperience: (section: ExperienceSectionKey, entryId: string) => void
  onSelectProject: (section: ExperienceSectionKey, entryId: string, projectId: string) => void
  onSelectSkillsSection: () => void
  onSelectBullet: (host: BulletHost, bulletId: string) => void
  onClearPendingFocus: () => void
}

interface SubProjectBlockProps {
  section: ExperienceSectionKey
  entryId: string
  project: SubProject
  revision: number
  className: string
  bulletAriaPrefix: string
  isSelectedProject: boolean
  selectedBulletId: string | null
  onSelectProject: () => void
  onSelectBullet: (bulletId: string) => void
  onUpdateField: (field: SubProjectField, next: RichTextValue) => void
  onUpdateBullet: (bulletId: string, next: RichTextValue) => void
}

function SubProjectBlock({
  project,
  revision,
  className,
  bulletAriaPrefix,
  isSelectedProject,
  selectedBulletId,
  onSelectProject,
  onSelectBullet,
  onUpdateField,
  onUpdateBullet,
}: SubProjectBlockProps) {
  const combinedClassName = isSelectedProject ? `${className} selected` : className

  return (
    <section
      className={combinedClassName}
      data-project={project.id}
      onClick={() => onSelectProject()}
    >
      <div className="project-heading">
        <InlineRichText
          as="span"
          className="project-title"
          ariaLabel="子项目名称"
          dataField="project-title"
          focusId={`project-title:${project.id}`}
          value={project.title}
          revision={revision}
          onActivate={onSelectProject}
          onChange={(next) => onUpdateField('title', next)}
        />
        <InlineRichText
          as="span"
          className="project-scope"
          ariaLabel="子项目职责"
          dataField="project-scope"
          value={project.scope}
          revision={revision}
          onActivate={onSelectProject}
          onChange={(next) => onUpdateField('scope', next)}
        />
        <InlineRichText
          as="span"
          className="date"
          ariaLabel="子项目时间"
          dataField="project-date"
          value={project.date}
          revision={revision}
          onActivate={onSelectProject}
          onChange={(next) => onUpdateField('date', next)}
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
        onActivate={onSelectProject}
        onChange={(next) => onUpdateField('background', next)}
      />
      <ul>
        {project.bullets.map((bullet, bulletIndex) => (
          <InlineRichText
            key={bullet.id}
            as="li"
            className={selectedBulletId === bullet.id ? 'selected' : undefined}
            ariaLabel={`${bulletAriaPrefix} ${bulletIndex + 1}`}
            dataField="project-bullet"
            focusId={`bullet:${bullet.id}`}
            value={bullet.content}
            revision={revision}
            multiline
            onActivate={() => onSelectBullet(bullet.id)}
            onChange={(next) => onUpdateBullet(bullet.id, next)}
          />
        ))}
      </ul>
    </section>
  )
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

function focusElementAtEnd(element: HTMLElement): void {
  element.focus()
  const selection = element.ownerDocument.getSelection()
  if (!selection) return
  const range = element.ownerDocument.createRange()
  range.selectNodeContents(element)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

export function ResumePaper({
  document,
  settings,
  revision,
  selection,
  pendingFocus,
  onMutateDocument,
  onSelectEducation,
  onSelectExperience,
  onSelectProject,
  onSelectSkillsSection,
  onSelectBullet,
  onClearPendingFocus,
}: ResumePaperProps) {
  const paperRef = useRef<HTMLElement | null>(null)
  const { header, sections } = document

  useEffect(() => {
    if (!pendingFocus || !paperRef.current) return
    const target = paperRef.current.querySelector<HTMLElement>(
      `[data-focus-id="${CSS.escape ? CSS.escape(pendingFocus.focusId) : pendingFocus.focusId}"]`,
    )
    if (target) {
      focusElementAtEnd(target)
    }
    onClearPendingFocus()
  }, [pendingFocus, onClearPendingFocus])

  const updateSubProject = (
    sectionKey: ExperienceSectionKey,
    entryId: string,
    projectId: string,
    field: SubProjectField,
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) => setSubProjectField(doc, sectionKey, entryId, projectId, field, next))
  }

  const updateBullet = (
    sectionKey: ExperienceSectionKey,
    entryId: string,
    projectId: string,
    bulletId: string,
    next: RichTextValue,
  ) => {
    onMutateDocument((doc) =>
      setProjectBullet(doc, sectionKey, entryId, projectId, bulletId, next),
    )
  }

  const isSkillsSelected = selection.bulletHost?.kind === 'skills'
  const selectedSkillBulletId =
    selection.bullet && selection.bullet.host.kind === 'skills'
      ? selection.bullet.bulletId
      : null

  return (
    <article
      ref={paperRef}
      id="resume"
      className="resume-paper"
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
            onChange={(next) => onMutateDocument((doc) => setHeaderField(doc, 'name', next))}
          />
          <InlineRichText
            as="p"
            className="resume-target"
            ariaLabel="求职意向"
            dataField="resume-target"
            value={header.target}
            revision={revision}
            multiline
            onChange={(next) => onMutateDocument((doc) => setHeaderField(doc, 'target', next))}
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
                onChange={(next) => onMutateDocument((doc) => setContactLine(doc, line.id, next))}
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
          onChange={(next) => onMutateDocument((doc) => setSectionTitle(doc, 'education', next))}
        />
        {sections.education.items.map((entry) => (
          <div
            key={entry.id}
            className="education-entry"
            data-education={entry.id}
            onClick={() => onSelectEducation(entry.id)}
          >
            <div className="education-main">
              <div className="school-line">
                <InlineRichText
                  as="span"
                  className="school-name"
                  ariaLabel="学校名称"
                  dataField="school-name"
                  focusId={`edu-school:${entry.id}`}
                  value={entry.school}
                  revision={revision}
                  onActivate={() => onSelectEducation(entry.id)}
                  onChange={(next) =>
                    onMutateDocument((doc) => setEducationField(doc, entry.id, 'school', next))
                  }
                />
                <InlineRichText
                  as="span"
                  className="school-badge"
                  ariaLabel="学校标签"
                  dataField="school-badge"
                  value={entry.badge}
                  revision={revision}
                  onActivate={() => onSelectEducation(entry.id)}
                  onChange={(next) =>
                    onMutateDocument((doc) => setEducationField(doc, entry.id, 'badge', next))
                  }
                />
              </div>
              <InlineRichText
                as="span"
                className="school-major"
                ariaLabel="专业与学历"
                dataField="school-major"
                value={entry.major}
                revision={revision}
                onActivate={() => onSelectEducation(entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setEducationField(doc, entry.id, 'major', next))
                }
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="就读时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onActivate={() => onSelectEducation(entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setEducationField(doc, entry.id, 'date', next))
                }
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
              onActivate={() => onSelectEducation(entry.id)}
              onChange={(next) =>
                onMutateDocument((doc) => setEducationField(doc, entry.id, 'detail', next))
              }
            />
          </div>
        ))}
      </section>

      {/* 3. 技能栏 */}
      <section
        data-section="skills"
        className={isSkillsSelected ? 'selected' : undefined}
        onClick={() => onSelectSkillsSection()}
      >
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="技能栏标题"
          dataField="section-title"
          value={sections.skills.title}
          revision={revision}
          onActivate={onSelectSkillsSection}
          onChange={(next) => onMutateDocument((doc) => setSectionTitle(doc, 'skills', next))}
        />
        <ul>
          {sections.skills.items.map((skill, index) => (
            <InlineRichText
              key={skill.id}
              as="li"
              className={selectedSkillBulletId === skill.id ? 'selected' : undefined}
              ariaLabel={`技能要点 ${index + 1}`}
              dataField="skill-bullet"
              focusId={`bullet:${skill.id}`}
              value={skill.content}
              revision={revision}
              multiline
              onActivate={() => onSelectBullet({ kind: 'skills' }, skill.id)}
              onChange={(next) => onMutateDocument((doc) => setSkillBullet(doc, skill.id, next))}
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
          onChange={(next) => onMutateDocument((doc) => setSectionTitle(doc, 'internships', next))}
        />
        {sections.internships.items.map((entry) => (
          <div key={entry.id} className="internship" data-internship={entry.id}>
            <div
              className="company-bar no-logo"
              onClick={() => onSelectExperience('internships', entry.id)}
            >
              <InlineRichText
                as="span"
                className="company-name"
                ariaLabel="公司名称"
                dataField="company-name"
                focusId={`internship-company:${entry.id}`}
                value={entry.company}
                revision={revision}
                onActivate={() => onSelectExperience('internships', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setInternshipField(doc, entry.id, 'company', next))
                }
              />
              <InlineRichText
                as="span"
                className="company-role"
                ariaLabel="岗位与部门"
                dataField="company-role"
                value={entry.role}
                revision={revision}
                onActivate={() => onSelectExperience('internships', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setInternshipField(doc, entry.id, 'role', next))
                }
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="经历时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onActivate={() => onSelectExperience('internships', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setInternshipField(doc, entry.id, 'date', next))
                }
              />
            </div>

            {entry.projects.map((project) => {
              const host: BulletHost = {
                kind: 'project',
                section: 'internships',
                entryId: entry.id,
                projectId: project.id,
              }
              const isSelectedProject =
                selection.activeProject?.section === 'internships' &&
                selection.activeProject.entryId === entry.id &&
                selection.activeProject.projectId === project.id
              const selectedBulletId =
                selection.bullet && isSameBulletHost(selection.bullet.host, host)
                  ? selection.bullet.bulletId
                  : null

              return (
                <SubProjectBlock
                  key={project.id}
                  section="internships"
                  entryId={entry.id}
                  project={project}
                  revision={revision}
                  className="project"
                  bulletAriaPrefix="项目要点"
                  isSelectedProject={isSelectedProject}
                  selectedBulletId={selectedBulletId}
                  onSelectProject={() => onSelectProject('internships', entry.id, project.id)}
                  onSelectBullet={(bulletId) => onSelectBullet(host, bulletId)}
                  onUpdateField={(field, next) =>
                    updateSubProject('internships', entry.id, project.id, field, next)
                  }
                  onUpdateBullet={(bulletId, next) =>
                    updateBullet('internships', entry.id, project.id, bulletId, next)
                  }
                />
              )
            })}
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
          onChange={(next) => onMutateDocument((doc) => setSectionTitle(doc, 'personal', next))}
        />
        {sections.personal.items.map((entry) => (
          <div key={entry.id} className="project-experience" data-personal={entry.id}>
            <div
              className="personal-heading no-logo"
              onClick={() => onSelectExperience('personal', entry.id)}
            >
              <InlineRichText
                as="span"
                className="project-title"
                ariaLabel="项目名称"
                dataField="personal-title"
                focusId={`personal-title:${entry.id}`}
                value={entry.title}
                revision={revision}
                onActivate={() => onSelectExperience('personal', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setPersonalField(doc, entry.id, 'title', next))
                }
              />
              <InlineRichText
                as="span"
                className="project-role"
                ariaLabel="项目职责"
                dataField="project-role"
                value={entry.role}
                revision={revision}
                onActivate={() => onSelectExperience('personal', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setPersonalField(doc, entry.id, 'role', next))
                }
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="项目时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                onActivate={() => onSelectExperience('personal', entry.id)}
                onChange={(next) =>
                  onMutateDocument((doc) => setPersonalField(doc, entry.id, 'date', next))
                }
              />
            </div>

            {entry.projects.map((project, projectIndex) => {
              const host: BulletHost = {
                kind: 'project',
                section: 'personal',
                entryId: entry.id,
                projectId: project.id,
              }
              const isSelectedProject =
                selection.activeProject?.section === 'personal' &&
                selection.activeProject.entryId === entry.id &&
                selection.activeProject.projectId === project.id
              const selectedBulletId =
                selection.bullet && isSameBulletHost(selection.bullet.host, host)
                  ? selection.bullet.bulletId
                  : null

              return (
                <SubProjectBlock
                  key={project.id}
                  section="personal"
                  entryId={entry.id}
                  project={project}
                  revision={revision}
                  className={projectIndex === 0 ? 'project project-summary' : 'project'}
                  bulletAriaPrefix="个人项目要点"
                  isSelectedProject={isSelectedProject}
                  selectedBulletId={selectedBulletId}
                  onSelectProject={() => onSelectProject('personal', entry.id, project.id)}
                  onSelectBullet={(bulletId) => onSelectBullet(host, bulletId)}
                  onUpdateField={(field, next) =>
                    updateSubProject('personal', entry.id, project.id, field, next)
                  }
                  onUpdateBullet={(bulletId, next) =>
                    updateBullet('personal', entry.id, project.id, bulletId, next)
                  }
                />
              )
            })}
          </div>
        ))}
      </section>
    </article>
  )
}
