import { z } from 'zod'

export const SAFE_LINK_PROTOCOL_RE = /^(https?:\/\/|mailto:)/i
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export const textInlineNodeSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
  bold: z.boolean().optional(),
})

export const linkInlineNodeSchema = z.object({
  type: z.literal('link'),
  href: z.string().refine((value) => SAFE_LINK_PROTOCOL_RE.test(value.trim()), {
    message: '仅支持 http://、https:// 或 mailto: 协议链接',
  }),
  children: z.array(textInlineNodeSchema),
})

export const breakInlineNodeSchema = z.object({
  type: z.literal('break'),
})

export const inlineNodeSchema = z.discriminatedUnion('type', [
  textInlineNodeSchema,
  linkInlineNodeSchema,
  breakInlineNodeSchema,
])

export const richTextValueSchema = z.array(inlineNodeSchema)

export const logoAssetSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('builtin'),
      key: z.string().min(1),
      name: z.string().min(1),
    }),
    z.object({
      type: z.literal('custom'),
      dataUrl: z.string().startsWith('data:image/'),
      name: z.string().optional(),
    }),
  ])
  .nullable()

export const contactLineSchema = z.object({
  id: z.string().min(1),
  content: richTextValueSchema,
})

export const resumeHeaderSchema = z.object({
  name: richTextValueSchema,
  target: richTextValueSchema,
  contacts: z.array(contactLineSchema),
  photoDataUrl: z.string().startsWith('data:image/').nullable().default(null),
})

export const educationEntrySchema = z.object({
  id: z.string().min(1),
  school: richTextValueSchema,
  badge: richTextValueSchema,
  major: richTextValueSchema,
  date: richTextValueSchema,
  detail: richTextValueSchema,
})

export const bulletItemSchema = z.object({
  id: z.string().min(1),
  content: richTextValueSchema,
})

export const subProjectSchema = z.object({
  id: z.string().min(1),
  title: richTextValueSchema,
  scope: richTextValueSchema,
  date: richTextValueSchema,
  background: richTextValueSchema,
  bullets: z.array(bulletItemSchema),
})

export const internshipEntrySchema = z.object({
  id: z.string().min(1),
  company: richTextValueSchema,
  role: richTextValueSchema,
  date: richTextValueSchema,
  logo: logoAssetSchema.default(null),
  projects: z.array(subProjectSchema),
})

export const personalProjectEntrySchema = z.object({
  id: z.string().min(1),
  title: richTextValueSchema,
  role: richTextValueSchema,
  date: richTextValueSchema,
  logo: logoAssetSchema.default(null),
  projects: z.array(subProjectSchema),
})

export const resumeDocumentSchema = z.object({
  header: resumeHeaderSchema,
  sections: z.object({
    education: z.object({
      title: richTextValueSchema,
      items: z.array(educationEntrySchema),
    }),
    skills: z.object({
      title: richTextValueSchema,
      items: z.array(bulletItemSchema),
    }),
    internships: z.object({
      title: richTextValueSchema,
      items: z.array(internshipEntrySchema),
    }),
    personal: z.object({
      title: richTextValueSchema,
      items: z.array(personalProjectEntrySchema),
    }),
  }),
})

function parseFiniteNumericInput(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function clampedNumber(min: number, max: number, fallback: number) {
  return z.preprocess((raw) => {
    const num = parseFiniteNumericInput(raw)
    if (num === null) return fallback
    return Math.min(max, Math.max(min, num))
  }, z.number().min(min).max(max))
}

function hexColor(fallback: string) {
  return z.preprocess((raw) => {
    if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
      return raw.trim()
    }
    return fallback
  }, z.string().regex(HEX_COLOR_RE))
}

export const LAYOUT_SETTING_BOUNDS = {
  fontSize: { min: 8.5, max: 12, defaultValue: 9.2 },
  lineHeight: { min: 1.15, max: 1.6, defaultValue: 1.23 },
  paraGap: { min: 0, max: 6, defaultValue: 1.3 },
  marginX: { min: 7, max: 16, defaultValue: 9 },
  marginY: { min: 5, max: 16, defaultValue: 6 },
} as const

export const layoutSettingsSchema = z.object({
  fontSize: clampedNumber(
    LAYOUT_SETTING_BOUNDS.fontSize.min,
    LAYOUT_SETTING_BOUNDS.fontSize.max,
    LAYOUT_SETTING_BOUNDS.fontSize.defaultValue,
  ),
  lineHeight: clampedNumber(
    LAYOUT_SETTING_BOUNDS.lineHeight.min,
    LAYOUT_SETTING_BOUNDS.lineHeight.max,
    LAYOUT_SETTING_BOUNDS.lineHeight.defaultValue,
  ),
  paraGap: clampedNumber(
    LAYOUT_SETTING_BOUNDS.paraGap.min,
    LAYOUT_SETTING_BOUNDS.paraGap.max,
    LAYOUT_SETTING_BOUNDS.paraGap.defaultValue,
  ),
  marginX: clampedNumber(
    LAYOUT_SETTING_BOUNDS.marginX.min,
    LAYOUT_SETTING_BOUNDS.marginX.max,
    LAYOUT_SETTING_BOUNDS.marginX.defaultValue,
  ),
  marginY: clampedNumber(
    LAYOUT_SETTING_BOUNDS.marginY.min,
    LAYOUT_SETTING_BOUNDS.marginY.max,
    LAYOUT_SETTING_BOUNDS.marginY.defaultValue,
  ),
  brandColor: hexColor('#183e59'),
  accentColor: hexColor('#a8442f'),
  showPhoto: z.boolean().default(false),
})

export const resumeSnapshotSchema = z.object({
  document: resumeDocumentSchema,
  settings: layoutSettingsSchema,
  updatedAt: z.string(),
})

export const workspaceStoreSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().optional(),
  draft: resumeSnapshotSchema,
})

export const resumeRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1),
  document: resumeDocumentSchema,
  settings: layoutSettingsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type TextInlineNode = z.infer<typeof textInlineNodeSchema>
export type LinkInlineNode = z.infer<typeof linkInlineNodeSchema>
export type BreakInlineNode = z.infer<typeof breakInlineNodeSchema>
export type InlineNode = z.infer<typeof inlineNodeSchema>
export type RichTextValue = z.infer<typeof richTextValueSchema>
export type LogoAsset = z.infer<typeof logoAssetSchema>
export type ContactLine = z.infer<typeof contactLineSchema>
export type ResumeHeader = z.infer<typeof resumeHeaderSchema>
export type EducationEntry = z.infer<typeof educationEntrySchema>
export type BulletItem = z.infer<typeof bulletItemSchema>
export type SubProject = z.infer<typeof subProjectSchema>
export type InternshipEntry = z.infer<typeof internshipEntrySchema>
export type PersonalProjectEntry = z.infer<typeof personalProjectEntrySchema>
export type ResumeDocument = z.infer<typeof resumeDocumentSchema>
export type LayoutSettings = z.infer<typeof layoutSettingsSchema>
export type ResumeSnapshot = z.infer<typeof resumeSnapshotSchema>
export type WorkspaceStoreData = z.infer<typeof workspaceStoreSchema>
export type ResumeRecord = z.infer<typeof resumeRecordSchema>

export interface ResumeSummary {
  id: string
  title: string
  target: string
  createdAt: string
  updatedAt: string
}
