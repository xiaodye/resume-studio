import { Button } from '@heroui/react'
import { Bold, Link2, Undo2 } from 'lucide-react'
import { type MouseEvent } from 'react'

import { useEditorContext } from '@/editor/EditorContext'

export interface EditorSidebarProps {
  canUndoText: boolean
  onUndoText: () => void
}

export function EditorSidebar({ canUndoText, onUndoText }: EditorSidebarProps) {
  const editor = useEditorContext()

  const preservePaperSelection = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
  }

  return (
    <aside
      aria-label="编辑工具栏"
      className="border-r border-[#d9e2e9] bg-white px-5 py-5 lg:sticky lg:top-[72px] lg:h-[calc(100vh-72px)] lg:overflow-y-auto"
    >
      <p className="m-0 mb-5 text-sm leading-relaxed text-[#526575]">
        直接点击右侧 A4 纸面上的任意文字即可修改；选中关键词后可使用下方工具栏加粗或挂链。
      </p>

      <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="text-tools-heading">
        <h2 id="text-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
          文字与子项目
        </h2>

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

        <div className="mt-2">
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
        </div>

        <p className="m-0 mt-3 text-xs leading-relaxed text-[#617180]">
          快捷键：⌘ / Ctrl + B 切换加粗；粘贴网页或飞书文档时自动保留混合加粗与链接并清除多余样式；按住 ⌘ / Ctrl + 点击可打开纸面超链接。
        </p>
      </section>
    </aside>
  )
}
