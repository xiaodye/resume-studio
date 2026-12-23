import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { type KeyboardEvent } from 'react'

import { useEditorActions, useEditorUiState } from '@/editor/EditorContext'

export function LinkEditModal() {
  const editor = useEditorActions()
  const uiState = useEditorUiState()
  const modalState = uiState?.linkModalState

  if (!editor || !modalState) return null

  const handleSubmit = () => {
    editor.submitLinkModal({ text: modalState.text, url: modalState.url })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      handleSubmit()
    }
  }

  return (
    <Modal
      isOpen={modalState.isOpen}
      onOpenChange={(open) => {
        if (!open) editor.closeLinkModal()
      }}
      placement="center"
      size="md"
      classNames={{ backdrop: 'no-print', wrapper: 'no-print' }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex flex-col gap-1 text-[#192c3c]">
              {modalState.isEditing ? '编辑链接' : '插入链接'}
            </ModalHeader>
            <ModalBody className="gap-4">
              <p className="m-0 text-xs leading-relaxed text-[#617180]">
                输入网址（支持自动补全 https://）或邮箱地址；编辑时普通点击改字，按住 ⌘ / Ctrl +
                点击可打开链接。
              </p>
              <Input
                label="显示文字"
                labelPlacement="outside"
                placeholder="例如：GitHub、在线演示（留空则显示网址）"
                value={modalState.text}
                onValueChange={(text) => editor.updateLinkModalDraft({ text })}
                onKeyDown={handleKeyDown}
                variant="bordered"
              />
              <Input
                label="链接地址"
                labelPlacement="outside"
                placeholder="例如：https://github.com/user/repo 或 github.com/user/repo"
                value={modalState.url}
                onValueChange={(url) => editor.updateLinkModalDraft({ url })}
                onKeyDown={handleKeyDown}
                isInvalid={Boolean(modalState.error)}
                errorMessage={modalState.error ?? undefined}
                variant="bordered"
              />
            </ModalBody>
            <ModalFooter className="flex items-center justify-between gap-2">
              <div>
                {modalState.isEditing ? (
                  <Button color="danger" variant="flat" size="sm" onPress={editor.removeActiveLink}>
                    取消链接
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="bordered" size="sm" onPress={editor.closeLinkModal}>
                  取消
                </Button>
                <Button size="sm" className="bg-[#183e59] text-white" onPress={handleSubmit}>
                  确定
                </Button>
              </div>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
