import {
  type BulletItem,
  type EducationEntry,
  type InternshipEntry,
  type PersonalProjectEntry,
  type RichTextValue,
  type SubProject,
} from './resume-schema'

let fallbackCounter = 0

function createId(prefix: string): string {
  fallbackCounter += 1
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now().toString(36)}-${fallbackCounter}`
}

function text(value: string): RichTextValue {
  return value ? [{ type: 'text', text: value }] : []
}

function boldLead(lead: string, rest: string): RichTextValue {
  return [
    { type: 'text', text: lead, bold: true },
    { type: 'text', text: rest },
  ]
}

export function createNewBullet(isSkill: boolean): BulletItem {
  return {
    id: createId(isSkill ? 'skill' : 'bullet'),
    content: isSkill
      ? boldLead('技能方向：', '写下你的核心技能、熟练工具、证书或语言能力。')
      : boldLead('新增要点：', '写下你采取的行动、交付的成果与具体指标。'),
  }
}

export function createNewEducationEntry(): EducationEntry {
  return {
    id: createId('edu'),
    school: text('新学校名称'),
    badge: text('211 / 双一流'),
    major: text('专业名称 ｜ 硕士 / 本科'),
    date: text('2025.09 — 2027.06'),
    detail: text('GPA、主修课程与荣誉奖项（可直接修改或换行补充）。'),
  }
}

export function createNewSubProject(title = '新增子项目'): SubProject {
  return {
    id: createId('proj'),
    title: text(title),
    scope: text('核心职责 / 负责模块'),
    date: text('起始时间 — 结束时间'),
    background: boldLead('项目背景：', '简述业务背景、目标与你在项目中的角色定位。'),
    bullets: [createNewBullet(false)],
  }
}

export function createNewInternshipEntry(): InternshipEntry {
  return {
    id: createId('intern'),
    company: text('新公司名称'),
    role: text('部门 · 岗位名称'),
    date: text('起始时间 — 结束时间'),
    logo: null,
    projects: [createNewSubProject('核心业务 / 项目名称')],
  }
}

export function createNewPersonalProjectEntry(): PersonalProjectEntry {
  return {
    id: createId('personal'),
    title: text('新项目名称'),
    role: text('项目角色 / 独立负责'),
    date: text('起始时间 — 结束时间'),
    logo: null,
    projects: [createNewSubProject('项目详情')],
  }
}
