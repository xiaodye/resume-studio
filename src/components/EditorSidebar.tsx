import { Button, Select, SelectItem } from '@heroui/react'
import { Bold, Link2, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { type MouseEvent } from 'react'

import { ExportPdfPanel, LayoutSettingsPanel } from '@/components/sidebar/LayoutSettingsPanel'
import { LogoPanel, PortraitPhotoPanel } from '@/components/sidebar/MediaPanels'
import { extractSingleKey } from '@/components/sidebar/select-utils'
import {
  CONTROL_BTN_CLASS,
  DANGER_BTN_CLASS,
  SIDEBAR_HEADING_CLASS,
  SIDEBAR_SECTION_CLASS,
  SIDEBAR_SELECT_CLASS_NAMES,
  UI_ICON_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { findExperienceEntry, findSubProject, getBulletsForHost } from '@/domain/document-mutations'
import { type ExperienceRef, type LogoTargetOption } from '@/domain/logo-targets'
import { type LayoutSettings, type ResumeDocument } from '@/domain/resume-schema'
import { useEditorActions } from '@/editor/EditorContext'
import { type ImageEncoder } from '@/media/image-processor'
import { richTextToPlainText } from '@/rich-text/inline-dom'
import {
  type BulletUndoStatus,
  type WorkspaceController,
  type WorkspaceSelection,
} from '@/store/workspace-store'

export interface EditorSidebarUndoFlags {
  canUndoText: boolean
  canUndoEducation: boolean
  canUndoExperience: boolean
  bulletUndoStatus: BulletUndoStatus
}

export interface EditorSidebarProps {
  document: ResumeDocument
  settings: LayoutSettings
  selection: WorkspaceSelection
  undoFlags: EditorSidebarUndoFlags
  logoTargets: LogoTargetOption[]
  selectedLogoTargetKey: string | null
  mobileToolsOpen: boolean
  encodeImage?: ImageEncoder
  onSelectLogoTargetKey: (key: string) => void
  onOpenLogoPicker: (target: ExperienceRef) => void
  onPrintPdf: () => void
  controller: WorkspaceController
}

function summarizeText(text: string, maxLen = 48): string {
  if (!text) return '（空白要点）'
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text
}

function getSelectedBulletSummary(doc: ResumeDocument, selection: WorkspaceSelection): string {
  if (!selection.bullet) {
    return '点击项目或技能中的要点即可新增或删除'
  }
  const list = getBulletsForHost(doc, selection.bullet.host)
  const index = list.findIndex((item) => item.id === selection.bullet!.bulletId)
  if (index === -1) {
    return '点击项目或技能中的要点即可新增或删除'
  }
  const text = richTextToPlainText(list[index]!.content)
  return `已选第 ${index + 1} 条：${summarizeText(text)}`
}

function getActiveContentSummary(doc: ResumeDocument, selection: WorkspaceSelection): string {
  if (selection.bulletHost?.kind === 'skills') {
    return '当前内容：技能栏（可新增或删除要点）'
  }
  if (selection.activeProject) {
    const proj = findSubProject(doc, selection.activeProject)
    if (selection.activeProject.section === 'personal') {
      const entry = doc.sections.personal.items.find(
        (item) => item.id === selection.activeProject!.entryId,
      )
      const isPrimary = entry?.projects[0]?.id === selection.activeProject.projectId
      const title = isPrimary
        ? richTextToPlainText(entry?.title ?? [])
        : richTextToPlainText(proj?.title ?? [])
      return `当前内容：${title || '未命名项目'}`
    }
    const title = richTextToPlainText(proj?.title ?? [])
    return `当前内容：${title || '未命名子项目'}`
  }
  if (selection.activeExperience) {
    const entry = findExperienceEntry(
      doc,
      selection.activeExperience.section,
      selection.activeExperience.entryId,
    )
    if (entry) {
      const label =
        'company' in entry ? richTextToPlainText(entry.company) : richTextToPlainText(entry.title)
      return `当前内容：${label || '当前经历'}（暂无子项目，可点击下方新增）`
    }
  }
  return '当前内容：点击简历中的项目或技能栏'
}

export function EditorSidebar({
  document,
  settings,
  selection,
  undoFlags,
  logoTargets,
  selectedLogoTargetKey,
  mobileToolsOpen,
  encodeImage,
  onSelectLogoTargetKey,
  onOpenLogoPicker,
  onPrintPdf,
  controller,
}: EditorSidebarProps) {
  const editor = useEditorActions()

  const preservePaperSelection = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
  }

  const educationItems = document.sections.education.items
  const internshipItems = document.sections.internships.items
  const personalItems = document.sections.personal.items

  const selectedBulletSummary = getSelectedBulletSummary(document, selection)
  const activeContentSummary = getActiveContentSummary(document, selection)
  const isSkillsHost = selection.bulletHost?.kind === 'skills'

  return (
    <aside
      id="editor-sidebar"
      aria-label="编辑工具栏"
      className={`no-print ${mobileToolsOpen ? 'block' : 'hidden'} border-r border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-4 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-56px)] lg:overflow-y-auto`}
    >
      {/* 1. 要点编辑 */}
      <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="bullet-tools-heading">
        <h2 id="bullet-tools-heading" className={SIDEBAR_HEADING_CLASS}>
          要点编辑
        </h2>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Plus className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!selection.bulletHost}
            onPress={controller.addBullet}
          >
            新增要点
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className={DANGER_BTN_CLASS}
            startContent={<Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!selection.bullet}
            onPress={controller.deleteSelectedBullet}
          >
            删除当前要点
          </Button>
        </div>

        <p
          aria-live="polite"
          className="m-0 mt-2 mb-3 text-xs leading-relaxed break-words text-[var(--ui-ink-muted)]"
        >
          {selectedBulletSummary}
        </p>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className={CONTROL_BTN_CLASS}
          startContent={<RotateCcw className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          isDisabled={!undoFlags.bulletUndoStatus.canRestore}
          title={
            undoFlags.bulletUndoStatus.blockedByDeletedProject
              ? '对应的项目已删除，请先恢复项目再恢复要点'
              : undefined
          }
          onPress={controller.restoreDeletedBullet}
        >
          撤销删除要点
        </Button>

        {undoFlags.bulletUndoStatus.blockedByDeletedProject ? (
          <p className="m-0 mt-2 text-xs leading-relaxed text-[var(--ui-warning)]">
            对应的项目已删除，请先恢复项目再恢复要点
          </p>
        ) : null}
      </section>

      {/* 2. 教育经历 */}
      <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="education-tools-heading">
        <h2 id="education-tools-heading" className={SIDEBAR_HEADING_CLASS}>
          教育经历
        </h2>

        <Select
          size="sm"
          variant="bordered"
          label="选择学校 / 学历"
          labelPlacement="outside-top"
          aria-label="选择教育经历"
          placeholder="暂无教育经历"
          className="mb-3"
          classNames={SIDEBAR_SELECT_CLASS_NAMES}
          isDisabled={educationItems.length === 0}
          selectedKeys={selection.educationId ? new Set([selection.educationId]) : new Set()}
          onSelectionChange={(keys) => {
            const nextId = extractSingleKey(keys)
            if (nextId) controller.selectEducation(nextId)
          }}
        >
          {educationItems.map((item, idx) => {
            const school = richTextToPlainText(item.school) || '未命名学校'
            const major = richTextToPlainText(item.major)
            return (
              <SelectItem key={item.id}>
                {`${idx + 1}. ${school}${major ? ` · ${major}` : ''}`}
              </SelectItem>
            )
          })}
        </Select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Plus className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            onPress={controller.addEducationEntry}
          >
            增加教育经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className={DANGER_BTN_CLASS}
            startContent={<Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!selection.educationId}
            onPress={controller.deleteSelectedEducation}
          >
            删除教育经历
          </Button>
        </div>

        <p className="m-0 mt-2 mb-3 text-xs leading-relaxed text-[var(--ui-ink-muted)]">
          新增经历插在所选学校前，学校标签清空即隐藏
        </p>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className={CONTROL_BTN_CLASS}
          startContent={<RotateCcw className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          isDisabled={!undoFlags.canUndoEducation}
          onPress={controller.restoreDeletedEducation}
        >
          撤销删除教育经历
        </Button>
      </section>

      {/* 3. 经历管理 */}
      <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="experience-tools-heading">
        <h2 id="experience-tools-heading" className={SIDEBAR_HEADING_CLASS}>
          经历管理
        </h2>

        <Select
          size="sm"
          variant="bordered"
          label="实习经历"
          labelPlacement="outside-top"
          aria-label="选择实习经历"
          placeholder="暂无实习经历"
          className="mb-3"
          classNames={SIDEBAR_SELECT_CLASS_NAMES}
          isDisabled={internshipItems.length === 0}
          selectedKeys={selection.internshipId ? new Set([selection.internshipId]) : new Set()}
          onSelectionChange={(keys) => {
            const nextId = extractSingleKey(keys)
            if (nextId) controller.selectExperience('internships', nextId)
          }}
        >
          {internshipItems.map((item, idx) => {
            const company = richTextToPlainText(item.company) || '未命名公司'
            const role = richTextToPlainText(item.role)
            return (
              <SelectItem key={item.id}>
                {`${idx + 1}. ${company}${role ? ` · ${role}` : ''}`}
              </SelectItem>
            )
          })}
        </Select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Plus className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            onPress={controller.addInternshipEntry}
          >
            增加实习经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className={DANGER_BTN_CLASS}
            startContent={<Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!selection.internshipId}
            onPress={controller.deleteSelectedInternship}
          >
            删除实习经历
          </Button>
        </div>

        <Select
          size="sm"
          variant="bordered"
          label="项目经历"
          labelPlacement="outside-top"
          aria-label="选择项目经历"
          placeholder="暂无项目经历"
          className="mt-4 mb-3"
          classNames={SIDEBAR_SELECT_CLASS_NAMES}
          isDisabled={personalItems.length === 0}
          selectedKeys={selection.personalId ? new Set([selection.personalId]) : new Set()}
          onSelectionChange={(keys) => {
            const nextId = extractSingleKey(keys)
            if (nextId) controller.selectExperience('personal', nextId)
          }}
        >
          {personalItems.map((item, idx) => {
            const title = richTextToPlainText(item.title) || '未命名项目'
            return <SelectItem key={item.id}>{`${idx + 1}. ${title}`}</SelectItem>
          })}
        </Select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Plus className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            onPress={controller.addPersonalEntry}
          >
            增加项目经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className={DANGER_BTN_CLASS}
            startContent={<Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!selection.personalId}
            onPress={controller.deleteSelectedPersonal}
          >
            删除项目经历
          </Button>
        </div>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className={`mt-3 ${CONTROL_BTN_CLASS}`}
          startContent={<RotateCcw className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          isDisabled={!undoFlags.canUndoExperience}
          onPress={controller.restoreDeletedExperience}
        >
          撤销最近一次删除
        </Button>
      </section>

      {/* 4. 公司 / 平台 Logo */}
      <LogoPanel
        options={logoTargets}
        selectedTargetKey={selectedLogoTargetKey}
        onSelectTargetKey={onSelectLogoTargetKey}
        onOpenLogoPicker={onOpenLogoPicker}
        onRemoveLogo={(target) =>
          controller.setExperienceLogo(target.section, target.entryId, null)
        }
      />

      {/* 5. 排版设置 */}
      <LayoutSettingsPanel settings={settings} onUpdateSettings={controller.updateLayoutSettings} />

      {/* 6. 文字与子项目 */}
      <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="text-tools-heading">
        <h2 id="text-tools-heading" className={SIDEBAR_HEADING_CLASS}>
          文字与子项目
        </h2>

        <p className="m-0 mb-3 text-xs leading-relaxed break-words text-[var(--ui-ink-muted)]">
          {activeContentSummary}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Bold className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            onMouseDown={preservePaperSelection}
            onPress={() => editor?.toggleBoldSelection()}
          >
            加粗 / 取消
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Undo2 className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={!undoFlags.canUndoText}
            onMouseDown={preservePaperSelection}
            onPress={controller.undoText}
          >
            撤销文字
          </Button>
        </div>

        <div className="mt-2 grid gap-2">
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Link2 className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            onMouseDown={preservePaperSelection}
            onPress={() => editor?.openLinkModal()}
          >
            插入 / 编辑链接
          </Button>
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Plus className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={isSkillsHost || !selection.activeExperience}
            onPress={controller.addSubProject}
          >
            增加当前经历的子项目
          </Button>
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            className={DANGER_BTN_CLASS}
            startContent={<Trash2 className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isDisabled={isSkillsHost || !selection.activeProject}
            onPress={controller.deleteSelectedSubProject}
          >
            删除当前子项目
          </Button>
        </div>

        <div className="mt-3 space-y-1 text-xs text-[var(--ui-ink-muted)]">
          <p className="m-0 flex flex-wrap items-center gap-1">
            <kbd className="ui-kbd">⌘</kbd>
            <span>/</span>
            <kbd className="ui-kbd">Ctrl</kbd>
            <span>+</span>
            <kbd className="ui-kbd">B</kbd>
            <span>切换加粗</span>
          </p>
          <p className="m-0 flex flex-wrap items-center gap-1">
            <kbd className="ui-kbd">⌘</kbd>
            <span>/</span>
            <kbd className="ui-kbd">Ctrl</kbd>
            <span>+</span>
            <kbd className="ui-kbd">点击</kbd>
            <span>打开纸面链接</span>
          </p>
        </div>
      </section>

      {/* 7. 照片 */}
      <PortraitPhotoPanel
        photoDataUrl={document.header.photoDataUrl}
        settings={settings}
        encodeImage={encodeImage}
        onSetPhoto={controller.setPortraitPhoto}
        onSetShowPhoto={controller.setShowPhoto}
      />

      {/* 8. 保存与导出 */}
      <ExportPdfPanel onPrintPdf={onPrintPdf} />
    </aside>
  )
}
