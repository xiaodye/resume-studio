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

import { CONTROL_BTN_CLASS, PRIMARY_BTN_CLASS } from '@/components/sidebar/ui-classes'
import { useEditorActions, useEditorUiState } from '@/editor/EditorContext'

const INPUT_CLASS_NAMES = {
  label: 'text-xs font-normal text-[var(--ui-ink-secondary)] pb-1',
  inputWrapper:
    'h-9 min-h-9 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] shadow-none hover:border-[var(--ui-ink-muted)] transition-colors duration-150',
  input: 'text-xs text-[var(--ui-ink)] placeholder:text-[var(--ui-ink-muted)]',
} as const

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
            <ModalHeader className="flex flex-col gap-1 text-base font-medium text-[var(--ui-ink)]">
              {modalState.isEditing ? '编辑链接' : '插入链接'}
            </ModalHeader>
            <ModalBody className="gap-4">
              <p className="m-0 flex flex-wrap items-center gap-1 text-xs leading-relaxed text-[var(--ui-ink-muted)]">
                <span>支持自动补全 https:// 或邮箱；按住</span>
                <kbd className="ui-kbd">⌘</kbd>
                <span>/</span>
                <kbd className="ui-kbd">Ctrl</kbd>
                <span>+</span>
                <kbd className="ui-kbd">点击</kbd>
                <span>可打开纸面链接</span>
              </p>
              <Input
                label="显示文字"
                labelPlacement="outside"
                placeholder="GitHub、在线演示（留空则显示网址）"
                value={modalState.text}
                onValueChange={(text) => editor.updateLinkModalDraft({ text })}
                onKeyDown={handleKeyDown}
                variant="bordered"
                classNames={INPUT_CLASS_NAMES}
              />
              <Input
                label="链接地址"
                labelPlacement="outside"
                placeholder="https://github.com/user/repo"
                value={modalState.url}
                onValueChange={(url) => editor.updateLinkModalDraft({ url })}
                onKeyDown={handleKeyDown}
                isInvalid={Boolean(modalState.error)}
                errorMessage={modalState.error ?? undefined}
                variant="bordered"
                classNames={INPUT_CLASS_NAMES}
              />
            </ModalBody>
            <ModalFooter className="flex items-center justify-between gap-2 border-t border-[var(--ui-border)]">
              <div>
                {modalState.isEditing ? (
                  <Button
                    color="danger"
                    variant="flat"
                    size="sm"
                    className="h-8 text-xs font-medium"
                    onPress={editor.removeActiveLink}
                  >
                    取消链接
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="bordered"
                  size="sm"
                  className={CONTROL_BTN_CLASS}
                  onPress={editor.closeLinkModal}
                >
                  取消
                </Button>
                <Button size="sm" className={PRIMARY_BTN_CLASS} onPress={handleSubmit}>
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
