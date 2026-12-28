import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { Pencil, Trash2 } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'

import { BackupHintBanner } from '@/components/BackupHintBanner'
import {
  CONTROL_BTN_CLASS,
  PRIMARY_BTN_CLASS,
  UI_ICON_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { normalizeResumeTitle } from '@/domain/resume-record'
import { type ResumeRecord } from '@/domain/resume-schema'

export interface RenameResumeModalProps {
  record: ResumeRecord | null
  onClose: () => void
  onSubmit: (id: string, nextTitle: string) => Promise<void>
}

export function RenameResumeModal({ record, onClose, onSubmit }: RenameResumeModalProps) {
  const [titleInput, setTitleInput] = useState(record?.title ?? '')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleConfirm = async () => {
    if (!record || submitting) return
    const normalized = normalizeResumeTitle(titleInput)
    if (!normalized) {
      setErrorMessage('简历标题不能为空')
      return
    }
    setErrorMessage(null)
    setSubmitting(true)
    try {
      await onSubmit(record.id, normalized)
    } catch {
      setErrorMessage('重命名失败，请重试')
      setSubmitting(false)
      return
    }
    setSubmitting(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    event.preventDefault()
    void handleConfirm()
  }

  return (
    <Modal
      isOpen={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      placement="center"
      size="sm"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
              <Pencil className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
              <span>重命名简历</span>
            </ModalHeader>
            <ModalBody className="gap-2">
              <Input
                autoFocus
                size="sm"
                variant="bordered"
                label="简历名称"
                labelPlacement="outside"
                placeholder="例如：2026 春招 · 字节前端"
                value={titleInput}
                isInvalid={errorMessage !== null}
                errorMessage={errorMessage ?? undefined}
                onValueChange={(value) => {
                  setTitleInput(value)
                  if (errorMessage) setErrorMessage(null)
                }}
                onKeyDown={handleKeyDown}
              />
            </ModalBody>
            <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
              <Button variant="bordered" size="sm" className={CONTROL_BTN_CLASS} onPress={onClose}>
                取消
              </Button>
              <Button
                size="sm"
                className={PRIMARY_BTN_CLASS}
                isLoading={submitting}
                onPress={() => void handleConfirm()}
              >
                保存
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}

export interface DeleteResumeModalProps {
  record: ResumeRecord | null
  onClose: () => void
  onExportBackup: (record: ResumeRecord) => void
  onConfirmDelete: (record: ResumeRecord) => Promise<void>
}

export function DeleteResumeModal({
  record,
  onClose,
  onExportBackup,
  onConfirmDelete,
}: DeleteResumeModalProps) {
  const [deleting, setDeleting] = useState(false)

  const handleConfirm = async () => {
    if (!record || deleting) return
    setDeleting(true)
    try {
      await onConfirmDelete(record)
    } catch {
      setDeleting(false)
      return
    }
    setDeleting(false)
  }

  return (
    <Modal
      isOpen={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      placement="center"
      size="md"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
              <Trash2
                className="size-4 shrink-0 text-[var(--ui-danger)]"
                strokeWidth={UI_ICON_STROKE}
              />
              <span>删除简历</span>
            </ModalHeader>
            <ModalBody className="gap-3">
              <p className="m-0 text-sm leading-relaxed text-[var(--ui-ink-secondary)]">
                确定要删除简历「
                <span className="font-medium text-[var(--ui-ink)]">{record?.title}</span>
                」吗？该简历的所有内容、证件照与自定义 Logo 将从本机永久移除。
              </p>
              {record ? (
                <BackupHintBanner
                  message="删除操作无法撤销，建议先导出 JSON 备份"
                  onExportBackup={() => onExportBackup(record)}
                />
              ) : null}
            </ModalBody>
            <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
              <Button variant="bordered" size="sm" className={CONTROL_BTN_CLASS} onPress={onClose}>
                取消
              </Button>
              <Button
                color="danger"
                size="sm"
                className="h-8 text-xs font-medium"
                isLoading={deleting}
                onPress={() => void handleConfirm()}
              >
                确认删除
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
