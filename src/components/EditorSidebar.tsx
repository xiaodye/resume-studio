import { Button } from '@heroui/react'
import { Bold, Link2, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { type MouseEvent } from 'react'

import {
  type ExperienceSectionKey,
  findSubProject,
  getBulletsForHost,
} from '@/domain/document-mutations'
import { type ResumeDocument } from '@/domain/resume-schema'
import { useEditorActions } from '@/editor/EditorContext'
import { richTextToPlainText } from '@/rich-text/inline-dom'
import {
  type BulletUndoStatus,
  type WorkspaceSelection,
} from '@/store/workspace-store'

export interface EditorSidebarProps {
  document: ResumeDocument
  selection: WorkspaceSelection
  canUndoText: boolean
  canUndoEducation: boolean
  canUndoExperience: boolean
  bulletUndoStatus: BulletUndoStatus
  onUndoText: () => void
  onSelectEducation: (educationId: string) => void
  onAddEducation: () => void
  onDeleteEducation: () => void
  onRestoreEducation: () => void
  onSelectExperience: (section: ExperienceSectionKey, entryId: string) => void
  onAddInternship: () => void
  onDeleteInternship: () => void
  onAddPersonal: () => void
  onDeletePersonal: () => void
  onAddSubProject: () => void
  onDeleteSubProject: () => void
  onRestoreExperience: () => void
  onAddBullet: () => void
  onDeleteBullet: () => void
  onRestoreBullet: () => void
}

const SELECT_CLASS =
  'mb-2.5 w-full rounded-md border border-[#c7d2dc] bg-white px-2.5 py-2 text-sm text-[#192c3c] focus:border-[#183e59] focus:outline-none'

function summarizeText(text: string, maxLen = 48): string {
  if (!text) return '（空白要点）'
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text
}

function getSelectedBulletSummary(
  doc: ResumeDocument,
  selection: WorkspaceSelection,
): string {
  if (!selection.bullet) {
    return '点击项目或技能中的一条要点，即可新增或单独删除。'
  }
  const list = getBulletsForHost(doc, selection.bullet.host)
  const index = list.findIndex((item) => item.id === selection.bullet!.bulletId)
  if (index === -1) {
    return '点击项目或技能中的一条要点，即可新增或单独删除。'
  }
  const text = richTextToPlainText(list[index]!.content)
  return `已选第 ${index + 1} 条：${summarizeText(text)}`
}

function getActiveContentSummary(
  doc: ResumeDocument,
  selection: WorkspaceSelection,
): string {
  if (selection.bulletHost?.kind === 'skills') {
    return '当前内容：技能栏（可新增或删除要点）'
  }
  if (selection.activeProject) {
    const { section, entryId, projectId } = selection.activeProject
    const proj = findSubProject(doc, section, entryId, projectId)
    if (section === 'personal') {
      const entry = doc.sections.personal.items.find((item) => item.id === entryId)
      const isPrimary = entry?.projects[0]?.id === projectId
      const title = isPrimary
        ? richTextToPlainText(entry?.title ?? [])
        : richTextToPlainText(proj?.title ?? [])
      return `当前内容：${title || '未命名项目'}`
    }
    const title = richTextToPlainText(proj?.title ?? [])
    return `当前内容：${title || '未命名子项目'}`
  }
  return '当前内容：点击简历中的项目或技能栏'
}

export function EditorSidebar({
  document,
  selection,
  canUndoText,
  canUndoEducation,
  canUndoExperience,
  bulletUndoStatus,
  onUndoText,
  onSelectEducation,
  onAddEducation,
  onDeleteEducation,
  onRestoreEducation,
  onSelectExperience,
  onAddInternship,
  onDeleteInternship,
  onAddPersonal,
  onDeletePersonal,
  onAddSubProject,
  onDeleteSubProject,
  onRestoreExperience,
  onAddBullet,
  onDeleteBullet,
  onRestoreBullet,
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
      aria-label="编辑工具栏"
      className="border-r border-[#d9e2e9] bg-white px-5 py-5 lg:sticky lg:top-[72px] lg:h-[calc(100vh-72px)] lg:overflow-y-auto"
    >
      <p className="m-0 mb-4 text-sm leading-relaxed text-[#526575]">
        直接点击右侧 A4 纸面上的任意文字即可修改；选中文字可加粗或加链接，点击任意经历或要点可快速增删与撤销。
      </p>

      {/* 1. 要点编辑 */}
      <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="bullet-tools-heading">
        <h2 id="bullet-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
          要点编辑
        </h2>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            startContent={<Plus className="size-3.5" />}
            isDisabled={!selection.bulletHost}
            onPress={onAddBullet}
          >
            ＋ 新增要点
          </Button>
          <Button
            size="sm"
            variant="bordered"
            color="danger"
            className="border-[#d3dde5] bg-white font-semibold"
            startContent={<Trash2 className="size-3.5" />}
            isDisabled={!selection.bullet}
            onPress={onDeleteBullet}
          >
            删除当前要点
          </Button>
        </div>

        <p
          aria-live="polite"
          className="m-0 mt-2.5 mb-2 text-xs leading-relaxed break-words text-[#667787]"
        >
          {selectedBulletSummary}
        </p>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
          startContent={<RotateCcw className="size-3.5" />}
          isDisabled={!bulletUndoStatus.canRestore}
          title={
            bulletUndoStatus.blockedByDeletedProject
              ? '对应的项目已删除，请先恢复项目，再恢复要点。'
              : undefined
          }
          onPress={onRestoreBullet}
        >
          撤销删除要点
        </Button>

        {bulletUndoStatus.blockedByDeletedProject ? (
          <p className="m-0 mt-1.5 text-xs leading-relaxed text-[#a15a26]">
            对应的项目已删除，请先恢复项目，再恢复要点。
          </p>
        ) : null}
      </section>

      {/* 2. 教育经历 */}
      <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="education-tools-heading">
        <h2 id="education-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
          教育经历
        </h2>

        <label className="mb-1.5 block text-xs font-medium text-[#526575]" htmlFor="educationTarget">
          选择学校 / 学历
        </label>
        <select
          id="educationTarget"
          aria-label="选择教育经历"
          className={SELECT_CLASS}
          value={selection.educationId ?? ''}
          disabled={educationItems.length === 0}
          onChange={(event) => onSelectEducation(event.target.value)}
        >
          {educationItems.length === 0 ? (
            <option value="">暂无教育经历</option>
          ) : (
            educationItems.map((item, idx) => {
              const school = richTextToPlainText(item.school) || '未命名学校'
              const major = richTextToPlainText(item.major)
              return (
                <option key={item.id} value={item.id}>
                  {`${idx + 1}. ${school}${major ? ` · ${major}` : ''}`}
                </option>
              )
            })
          )}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            onPress={onAddEducation}
          >
            ＋ 增加教育经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            color="danger"
            className="border-[#d3dde5] bg-white font-semibold"
            isDisabled={!selection.educationId}
            onPress={onDeleteEducation}
          >
            删除教育经历
          </Button>
        </div>

        <p className="m-0 mt-2 mb-2 text-xs leading-relaxed text-[#617180]">
          新增经历放在所选学校前，建议由近到远排列；学校标签可直接清空隐藏。
        </p>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
          startContent={<RotateCcw className="size-3.5" />}
          isDisabled={!canUndoEducation}
          onPress={onRestoreEducation}
        >
          撤销删除教育经历
        </Button>
      </section>

      {/* 3. 经历管理 */}
      <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="experience-tools-heading">
        <h2 id="experience-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
          经历管理
        </h2>

        <label className="mb-1.5 block text-xs font-medium text-[#526575]" htmlFor="internshipTarget">
          实习经历
        </label>
        <select
          id="internshipTarget"
          aria-label="选择实习经历"
          className={SELECT_CLASS}
          value={selection.internshipId ?? ''}
          disabled={internshipItems.length === 0}
          onChange={(event) => onSelectExperience('internships', event.target.value)}
        >
          {internshipItems.length === 0 ? (
            <option value="">暂无实习经历</option>
          ) : (
            internshipItems.map((item, idx) => {
              const company = richTextToPlainText(item.company) || '未命名公司'
              const role = richTextToPlainText(item.role)
              return (
                <option key={item.id} value={item.id}>
                  {`${idx + 1}. ${company}${role ? ` · ${role}` : ''}`}
                </option>
              )
            })
          )}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            onPress={onAddInternship}
          >
            ＋ 增加实习经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            color="danger"
            className="border-[#d3dde5] bg-white font-semibold"
            isDisabled={!selection.internshipId}
            onPress={onDeleteInternship}
          >
            删除实习经历
          </Button>
        </div>

        <label
          className="mt-4 mb-1.5 block text-xs font-medium text-[#526575]"
          htmlFor="personalTarget"
        >
          项目经历
        </label>
        <select
          id="personalTarget"
          aria-label="选择项目经历"
          className={SELECT_CLASS}
          value={selection.personalId ?? ''}
          disabled={personalItems.length === 0}
          onChange={(event) => onSelectExperience('personal', event.target.value)}
        >
          {personalItems.length === 0 ? (
            <option value="">暂无项目经历</option>
          ) : (
            personalItems.map((item, idx) => {
              const title = richTextToPlainText(item.title) || '未命名项目'
              return (
                <option key={item.id} value={item.id}>
                  {`${idx + 1}. ${title}`}
                </option>
              )
            })
          )}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            onPress={onAddPersonal}
          >
            ＋ 增加项目经历
          </Button>
          <Button
            size="sm"
            variant="bordered"
            color="danger"
            className="border-[#d3dde5] bg-white font-semibold"
            isDisabled={!selection.personalId}
            onPress={onDeletePersonal}
          >
            删除项目经历
          </Button>
        </div>

        <Button
          fullWidth
          size="sm"
          variant="bordered"
          className="mt-3 border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
          startContent={<RotateCcw className="size-3.5" />}
          isDisabled={!canUndoExperience}
          onPress={onRestoreExperience}
        >
          撤销最近一次删除
        </Button>
      </section>

      {/* 4. 文字与子项目 */}
      <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="text-tools-heading">
        <h2 id="text-tools-heading" className="m-0 mb-2 text-[15px] font-bold text-[#192c3c]">
          文字与子项目
        </h2>

        <p className="m-0 mb-3 text-xs leading-relaxed break-words text-[#667787]">
          {activeContentSummary}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            startContent={<Bold className="size-4" />}
            onMouseDown={preservePaperSelection}
            onPress={() => editor?.toggleBoldSelection()}
          >
            加粗 / 取消
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            startContent={<Undo2 className="size-4" />}
            isDisabled={!canUndoText}
            onMouseDown={preservePaperSelection}
            onPress={onUndoText}
          >
            撤销文字
          </Button>
        </div>

        <div className="mt-2 grid gap-2">
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            startContent={<Link2 className="size-4" />}
            onMouseDown={preservePaperSelection}
            onPress={() => editor?.openLinkModal()}
          >
            插入 / 编辑链接
          </Button>
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
            isDisabled={isSkillsHost || !selection.activeExperience}
            onPress={onAddSubProject}
          >
            ＋ 增加当前经历的子项目
          </Button>
          <Button
            fullWidth
            size="sm"
            variant="bordered"
            color="danger"
            className="border-[#d3dde5] bg-white font-semibold"
            isDisabled={isSkillsHost || !selection.activeProject}
            onPress={onDeleteSubProject}
          >
            删除当前子项目
          </Button>
        </div>

        <p className="m-0 mt-3 text-xs leading-relaxed text-[#617180]">
          快捷键：⌘ / Ctrl + B 切换加粗；按住 ⌘ / Ctrl + 点击可打开纸面超链接。
        </p>
      </section>
    </aside>
  )
}
