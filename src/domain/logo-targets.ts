import { type ExperienceSectionKey } from '@/domain/document-mutations'
import { type LogoAsset, type ResumeDocument } from '@/domain/resume-schema'
import { richTextToPlainText } from '@/rich-text/inline-dom'

export interface ExperienceRef {
  section: ExperienceSectionKey
  entryId: string
}

export interface LogoTargetOption extends ExperienceRef {
  compositeKey: string
  label: string
  logo: LogoAsset
}

export function toExperienceKey(ref: ExperienceRef): string {
  return `${ref.section}:${ref.entryId}`
}

export function buildLogoTargetOptions(doc: ResumeDocument): LogoTargetOption[] {
  const options: LogoTargetOption[] = []
  doc.sections.internships.items.forEach((item) => {
    const ref: ExperienceRef = { section: 'internships', entryId: item.id }
    options.push({
      ...ref,
      compositeKey: toExperienceKey(ref),
      label: richTextToPlainText(item.company) || '未命名公司',
      logo: item.logo,
    })
  })
  doc.sections.personal.items.forEach((item) => {
    const ref: ExperienceRef = { section: 'personal', entryId: item.id }
    options.push({
      ...ref,
      compositeKey: toExperienceKey(ref),
      label: richTextToPlainText(item.title) || '未命名项目',
      logo: item.logo,
    })
  })
  return options
}
