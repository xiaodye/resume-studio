import { type CSSProperties, type KeyboardEvent, useEffect, useRef } from 'react'

import { resolveLogoImage } from '@/assets/logo-catalog'
import { InlineRichText } from '@/components/InlineRichText'
import {
  type BulletHost,
  type ExperienceSectionKey,
  type ProjectRef,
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
import { type ExperienceRef } from '@/domain/logo-targets'
import {
  type LayoutSettings,
  type LogoAsset,
  type ResumeDocument,
  type RichTextValue,
  type SubProject,
} from '@/domain/resume-schema'
import { richTextToPlainText } from '@/rich-text/inline-dom'
import { focusTargetId } from '@/store/focus-target'
import { type PendingFocusRequest, type WorkspaceSelection } from '@/store/workspace-store'

export interface ResumePaperProps {
  document: ResumeDocument
  settings: LayoutSettings
  readOnly?: boolean
  revision?: number
  selection?: WorkspaceSelection
  pendingFocus?: PendingFocusRequest | null
  scale?: number
  onPaperElementChange?: (element: HTMLElement | null) => void
  onMutateDocument?: (updater: (doc: ResumeDocument) => ResumeDocument) => void
  onSelectEducation?: (educationId: string) => void
  onSelectExperience?: (section: ExperienceSectionKey, entryId: string) => void
  onSelectProject?: (ref: ProjectRef) => void
  onSelectSkillsSection?: () => void
  onSelectBullet?: (host: BulletHost, bulletId: string) => void
  onOpenLogoPicker?: (target: ExperienceRef) => void
  onClearPendingFocus?: () => void
}

function LogoSlotButton({
  logo,
  entryName,
  readOnly,
  onOpen,
}: {
  logo: LogoAsset
  entryName: string
  readOnly: boolean
  onOpen?: () => void
}) {
  const resolved = resolveLogoImage(logo, entryName)
  if (!resolved) return null

  if (readOnly) {
    return (
      <span className="logo-slot">
        <img className="company-logo" src={resolved.src} alt={resolved.alt} />
      </span>
    )
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      onOpen?.()
    }
  }

  return (
    <span
      className="logo-slot"
      role="button"
      tabIndex={0}
      aria-label={`替换${entryName || resolved.alt}的 Logo`}
      onClick={(event) => {
        event.stopPropagation()
        onOpen?.()
      }}
      onKeyDown={handleKeyDown}
    >
      <img className="company-logo" src={resolved.src} alt={resolved.alt} />
    </span>
  )
}

interface SubProjectBlockProps {
  project: SubProject
  revision: number
  readOnly: boolean
  className: string
  bulletAriaPrefix: string
  isSelectedProject: boolean
  selectedBulletId: string | null
  onSelectProject?: () => void
  onSelectBullet?: (bulletId: string) => void
  onUpdateField?: (field: SubProjectField, next: RichTextValue) => void
  onUpdateBullet?: (bulletId: string, next: RichTextValue) => void
}

function SubProjectBlock({
  project,
  revision,
  readOnly,
  className,
  bulletAriaPrefix,
  isSelectedProject,
  selectedBulletId,
  onSelectProject,
  onSelectBullet,
  onUpdateField,
  onUpdateBullet,
}: SubProjectBlockProps) {
  const combinedClassName = !readOnly && isSelectedProject ? `${className} selected` : className

  return (
    <section
      className={combinedClassName}
      data-project={project.id}
      onClick={readOnly ? undefined : () => onSelectProject?.()}
    >
      <div className="project-heading">
        <InlineRichText
          as="span"
          className="project-title"
          ariaLabel="子项目名称"
          dataField="project-title"
          focusId={readOnly ? undefined : focusTargetId.subProjectTitle(project.id)}
          value={project.title}
          revision={revision}
          readOnly={readOnly}
          onActivate={readOnly ? undefined : onSelectProject}
          onChange={readOnly ? undefined : (next) => onUpdateField?.('title', next)}
        />
        <InlineRichText
          as="span"
          className="project-scope"
          ariaLabel="子项目职责"
          dataField="project-scope"
          value={project.scope}
          revision={revision}
          readOnly={readOnly}
          onActivate={readOnly ? undefined : onSelectProject}
          onChange={readOnly ? undefined : (next) => onUpdateField?.('scope', next)}
        />
        <InlineRichText
          as="span"
          className="date"
          ariaLabel="子项目时间"
          dataField="project-date"
          value={project.date}
          revision={revision}
          readOnly={readOnly}
          onActivate={readOnly ? undefined : onSelectProject}
          onChange={readOnly ? undefined : (next) => onUpdateField?.('date', next)}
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
        readOnly={readOnly}
        onActivate={readOnly ? undefined : onSelectProject}
        onChange={readOnly ? undefined : (next) => onUpdateField?.('background', next)}
      />
      <ul>
        {project.bullets.map((bullet, bulletIndex) => (
          <InlineRichText
            key={bullet.id}
            as="li"
            className={!readOnly && selectedBulletId === bullet.id ? 'selected' : undefined}
            ariaLabel={`${bulletAriaPrefix} ${bulletIndex + 1}`}
            dataField="project-bullet"
            focusId={readOnly ? undefined : focusTargetId.bullet(bullet.id)}
            value={bullet.content}
            revision={revision}
            multiline
            readOnly={readOnly}
            onActivate={readOnly ? undefined : () => onSelectBullet?.(bullet.id)}
            onChange={readOnly ? undefined : (next) => onUpdateBullet?.(bullet.id, next)}
          />
        ))}
      </ul>
    </section>
  )
}

interface ExperienceSubProjectsProps {
  section: ExperienceSectionKey
  entryId: string
  projects: SubProject[]
  revision: number
  readOnly: boolean
  selection?: WorkspaceSelection
  bulletAriaPrefix: string
  markFirstSummary?: boolean
  onSelectProject?: (ref: ProjectRef) => void
  onSelectBullet?: (host: BulletHost, bulletId: string) => void
  onUpdateField?: (ref: ProjectRef, field: SubProjectField, next: RichTextValue) => void
  onUpdateBullet?: (ref: ProjectRef, bulletId: string, next: RichTextValue) => void
}

function ExperienceSubProjects({
  section,
  entryId,
  projects,
  revision,
  readOnly,
  selection,
  bulletAriaPrefix,
  markFirstSummary = false,
  onSelectProject,
  onSelectBullet,
  onUpdateField,
  onUpdateBullet,
}: ExperienceSubProjectsProps) {
  return (
    <>
      {projects.map((project, projectIndex) => {
        const ref: ProjectRef = { section, entryId, projectId: project.id }
        const host: BulletHost = { kind: 'project', ...ref }
        const isSelectedProject =
          !readOnly &&
          selection?.activeProject?.section === section &&
          selection.activeProject.entryId === entryId &&
          selection.activeProject.projectId === project.id
        const selectedBulletId =
          !readOnly && selection?.bullet && isSameBulletHost(selection.bullet.host, host)
            ? selection.bullet.bulletId
            : null

        return (
          <SubProjectBlock
            key={project.id}
            project={project}
            revision={revision}
            readOnly={readOnly}
            className={
              markFirstSummary && projectIndex === 0 ? 'project project-summary' : 'project'
            }
            bulletAriaPrefix={bulletAriaPrefix}
            isSelectedProject={isSelectedProject}
            selectedBulletId={selectedBulletId}
            onSelectProject={readOnly ? undefined : () => onSelectProject?.(ref)}
            onSelectBullet={readOnly ? undefined : (bulletId) => onSelectBullet?.(host, bulletId)}
            onUpdateField={
              readOnly ? undefined : (field, next) => onUpdateField?.(ref, field, next)
            }
            onUpdateBullet={
              readOnly ? undefined : (bulletId, next) => onUpdateBullet?.(ref, bulletId, next)
            }
          />
        )
      })}
    </>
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
  readOnly = false,
  revision = 0,
  selection,
  pendingFocus = null,
  scale = 1,
  onPaperElementChange,
  onMutateDocument,
  onSelectEducation,
  onSelectExperience,
  onSelectProject,
  onSelectSkillsSection,
  onSelectBullet,
  onOpenLogoPicker,
  onClearPendingFocus,
}: ResumePaperProps) {
  const paperRef = useRef<HTMLElement | null>(null)
  const { header, sections } = document

  const setPaperRef = (node: HTMLElement | null) => {
    paperRef.current = node
    onPaperElementChange?.(node)
  }

  useEffect(() => {
    if (readOnly || !pendingFocus || !paperRef.current) return
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(pendingFocus.focusId)
        : pendingFocus.focusId
    const target = paperRef.current.querySelector<HTMLElement>(`[data-focus-id="${escapedId}"]`)
    if (target) {
      focusElementAtEnd(target)
    }
    onClearPendingFocus?.()
  }, [readOnly, pendingFocus, onClearPendingFocus])

  const handleUpdateSubProject = (ref: ProjectRef, field: SubProjectField, next: RichTextValue) => {
    onMutateDocument?.((doc) => setSubProjectField(doc, ref, field, next))
  }

  const handleUpdateBullet = (ref: ProjectRef, bulletId: string, next: RichTextValue) => {
    onMutateDocument?.((doc) => setProjectBullet(doc, ref, bulletId, next))
  }

  const isSkillsSelected = !readOnly && selection?.bulletHost?.kind === 'skills'
  const selectedSkillBulletId =
    !readOnly && selection?.bullet && selection.bullet.host.kind === 'skills'
      ? selection.bullet.bulletId
      : null

  const showPortraitArea = readOnly
    ? settings.showPhoto && Boolean(header.photoDataUrl)
    : settings.showPhoto
  const paperClassName = [
    'resume-paper',
    readOnly ? 'read-only' : '',
    showPortraitArea ? '' : 'hide-photo',
  ]
    .filter(Boolean)
    .join(' ')

  const paperStyle: CSSProperties = {
    ...toPaperCssVars(settings),
    transform: `scale(${scale})`,
  }

  return (
    <article
      ref={setPaperRef}
      id={readOnly ? undefined : 'resume'}
      className={paperClassName}
      style={paperStyle}
      aria-label={readOnly ? undefined : '可编辑简历'}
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
            readOnly={readOnly}
            onChange={
              readOnly
                ? undefined
                : (next) => onMutateDocument?.((doc) => setHeaderField(doc, 'name', next))
            }
          />
          <InlineRichText
            as="p"
            className="resume-target"
            ariaLabel="求职意向"
            dataField="resume-target"
            value={header.target}
            revision={revision}
            multiline
            readOnly={readOnly}
            onChange={
              readOnly
                ? undefined
                : (next) => onMutateDocument?.((doc) => setHeaderField(doc, 'target', next))
            }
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
                readOnly={readOnly}
                onChange={
                  readOnly
                    ? undefined
                    : (next) => onMutateDocument?.((doc) => setContactLine(doc, line.id, next))
                }
              />
            ))}
          </div>
        </div>

        <div className={header.photoDataUrl ? 'portrait-area' : 'portrait-area empty'}>
          {header.photoDataUrl ? (
            <img className="portrait" src={header.photoDataUrl} alt="个人照片" />
          ) : null}
          {!readOnly ? (
            <div className="portrait-placeholder">
              <span>照片位置</span>
              <small>可上传或隐藏</small>
            </div>
          ) : null}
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
          readOnly={readOnly}
          onChange={
            readOnly
              ? undefined
              : (next) => onMutateDocument?.((doc) => setSectionTitle(doc, 'education', next))
          }
        />
        {sections.education.items.map((entry) => (
          <div
            key={entry.id}
            className="education-entry"
            data-education={entry.id}
            onClick={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
          >
            <div className="education-main">
              <div className="school-line">
                <InlineRichText
                  as="span"
                  className="school-name"
                  ariaLabel="学校名称"
                  dataField="school-name"
                  focusId={readOnly ? undefined : focusTargetId.educationSchool(entry.id)}
                  value={entry.school}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setEducationField(doc, entry.id, 'school', next),
                          )
                  }
                />
                <InlineRichText
                  as="span"
                  className="school-badge"
                  ariaLabel="学校标签"
                  dataField="school-badge"
                  value={entry.badge}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setEducationField(doc, entry.id, 'badge', next),
                          )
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
                readOnly={readOnly}
                onActivate={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
                onChange={
                  readOnly
                    ? undefined
                    : (next) =>
                        onMutateDocument?.((doc) => setEducationField(doc, entry.id, 'major', next))
                }
              />
              <InlineRichText
                as="span"
                className="date"
                ariaLabel="就读时间"
                dataField="date"
                value={entry.date}
                revision={revision}
                readOnly={readOnly}
                onActivate={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
                onChange={
                  readOnly
                    ? undefined
                    : (next) =>
                        onMutateDocument?.((doc) => setEducationField(doc, entry.id, 'date', next))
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
              readOnly={readOnly}
              onActivate={readOnly ? undefined : () => onSelectEducation?.(entry.id)}
              onChange={
                readOnly
                  ? undefined
                  : (next) =>
                      onMutateDocument?.((doc) => setEducationField(doc, entry.id, 'detail', next))
              }
            />
          </div>
        ))}
      </section>

      {/* 3. 技能栏 */}
      <section
        data-section="skills"
        className={isSkillsSelected ? 'selected' : undefined}
        onClick={readOnly ? undefined : () => onSelectSkillsSection?.()}
      >
        <InlineRichText
          as="h2"
          className="section-title"
          ariaLabel="技能栏标题"
          dataField="section-title"
          value={sections.skills.title}
          revision={revision}
          readOnly={readOnly}
          onActivate={readOnly ? undefined : onSelectSkillsSection}
          onChange={
            readOnly
              ? undefined
              : (next) => onMutateDocument?.((doc) => setSectionTitle(doc, 'skills', next))
          }
        />
        <ul>
          {sections.skills.items.map((skill, index) => (
            <InlineRichText
              key={skill.id}
              as="li"
              className={selectedSkillBulletId === skill.id ? 'selected' : undefined}
              ariaLabel={`技能要点 ${index + 1}`}
              dataField="skill-bullet"
              focusId={readOnly ? undefined : focusTargetId.bullet(skill.id)}
              value={skill.content}
              revision={revision}
              multiline
              readOnly={readOnly}
              onActivate={
                readOnly ? undefined : () => onSelectBullet?.({ kind: 'skills' }, skill.id)
              }
              onChange={
                readOnly
                  ? undefined
                  : (next) => onMutateDocument?.((doc) => setSkillBullet(doc, skill.id, next))
              }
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
          readOnly={readOnly}
          onChange={
            readOnly
              ? undefined
              : (next) => onMutateDocument?.((doc) => setSectionTitle(doc, 'internships', next))
          }
        />
        {sections.internships.items.map((entry) => {
          const hasLogo = resolveLogoImage(entry.logo) !== null
          const companyName = richTextToPlainText(entry.company)
          return (
            <div key={entry.id} className="internship" data-internship={entry.id}>
              <div
                className={hasLogo ? 'company-bar' : 'company-bar no-logo'}
                onClick={readOnly ? undefined : () => onSelectExperience?.('internships', entry.id)}
              >
                <LogoSlotButton
                  logo={entry.logo}
                  entryName={companyName}
                  readOnly={readOnly}
                  onOpen={
                    readOnly
                      ? undefined
                      : () => onOpenLogoPicker?.({ section: 'internships', entryId: entry.id })
                  }
                />
                <InlineRichText
                  as="span"
                  className="company-name"
                  ariaLabel="公司名称"
                  dataField="company-name"
                  focusId={readOnly ? undefined : focusTargetId.internshipCompany(entry.id)}
                  value={entry.company}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('internships', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setInternshipField(doc, entry.id, 'company', next),
                          )
                  }
                />
                <InlineRichText
                  as="span"
                  className="company-role"
                  ariaLabel="岗位与部门"
                  dataField="company-role"
                  value={entry.role}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('internships', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setInternshipField(doc, entry.id, 'role', next),
                          )
                  }
                />
                <InlineRichText
                  as="span"
                  className="date"
                  ariaLabel="经历时间"
                  dataField="date"
                  value={entry.date}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('internships', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setInternshipField(doc, entry.id, 'date', next),
                          )
                  }
                />
              </div>

              <ExperienceSubProjects
                section="internships"
                entryId={entry.id}
                projects={entry.projects}
                revision={revision}
                readOnly={readOnly}
                selection={selection}
                bulletAriaPrefix="项目要点"
                onSelectProject={onSelectProject}
                onSelectBullet={onSelectBullet}
                onUpdateField={handleUpdateSubProject}
                onUpdateBullet={handleUpdateBullet}
              />
            </div>
          )
        })}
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
          readOnly={readOnly}
          onChange={
            readOnly
              ? undefined
              : (next) => onMutateDocument?.((doc) => setSectionTitle(doc, 'personal', next))
          }
        />
        {sections.personal.items.map((entry) => {
          const hasLogo = resolveLogoImage(entry.logo) !== null
          const projectTitle = richTextToPlainText(entry.title)
          return (
            <div key={entry.id} className="project-experience" data-personal={entry.id}>
              <div
                className={hasLogo ? 'personal-heading' : 'personal-heading no-logo'}
                onClick={readOnly ? undefined : () => onSelectExperience?.('personal', entry.id)}
              >
                <LogoSlotButton
                  logo={entry.logo}
                  entryName={projectTitle}
                  readOnly={readOnly}
                  onOpen={
                    readOnly
                      ? undefined
                      : () => onOpenLogoPicker?.({ section: 'personal', entryId: entry.id })
                  }
                />
                <InlineRichText
                  as="span"
                  className="project-title"
                  ariaLabel="项目名称"
                  dataField="personal-title"
                  focusId={readOnly ? undefined : focusTargetId.personalTitle(entry.id)}
                  value={entry.title}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('personal', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) =>
                            setPersonalField(doc, entry.id, 'title', next),
                          )
                  }
                />
                <InlineRichText
                  as="span"
                  className="project-role"
                  ariaLabel="项目职责"
                  dataField="project-role"
                  value={entry.role}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('personal', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) => setPersonalField(doc, entry.id, 'role', next))
                  }
                />
                <InlineRichText
                  as="span"
                  className="date"
                  ariaLabel="项目时间"
                  dataField="date"
                  value={entry.date}
                  revision={revision}
                  readOnly={readOnly}
                  onActivate={
                    readOnly ? undefined : () => onSelectExperience?.('personal', entry.id)
                  }
                  onChange={
                    readOnly
                      ? undefined
                      : (next) =>
                          onMutateDocument?.((doc) => setPersonalField(doc, entry.id, 'date', next))
                  }
                />
              </div>

              <ExperienceSubProjects
                section="personal"
                entryId={entry.id}
                projects={entry.projects}
                revision={revision}
                readOnly={readOnly}
                selection={selection}
                bulletAriaPrefix="个人项目要点"
                markFirstSummary
                onSelectProject={onSelectProject}
                onSelectBullet={onSelectBullet}
                onUpdateField={handleUpdateSubProject}
                onUpdateBullet={handleUpdateBullet}
              />
            </div>
          )
        })}
      </section>
    </article>
  )
}
