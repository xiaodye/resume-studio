import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { Download, RotateCcw } from 'lucide-react'

export interface ResetTemplateModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  onExportBackup: () => void
}

export function ResetTemplateModal({
  isOpen,
  onClose,
  onConfirm,
  onExportBackup,
}: ResetTemplateModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      placement="center"
      size="md"
      classNames={{ backdrop: 'no-print', wrapper: 'no-print' }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex items-center gap-2 text-[#192c3c]">
              <RotateCcw className="size-4 text-danger" />
              <span>还原原始模板</span>
            </ModalHeader>
            <ModalBody className="gap-3">
              <p className="m-0 text-sm leading-relaxed text-[#354858]">
                确认后将把当前简历内容恢复为初始示例模板（证件照与自定义 Logo 会一并清除），但会保留您当前的排版设置。
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9e2e9] bg-[#f5f8fa] px-3 py-2.5">
                <span className="text-xs text-[#526575]">
                  此操作无法撤销，建议先导出 JSON 备份。
                </span>
                <Button
                  size="sm"
                  variant="bordered"
                  className="border-[#c6d2dc] bg-white font-medium text-[#192c3c]"
                  startContent={<Download className="size-3.5" />}
                  onPress={onExportBackup}
                >
                  先导出 JSON 备份
                </Button>
              </div>
            </ModalBody>
            <ModalFooter className="flex items-center justify-end gap-2">
              <Button variant="bordered" size="sm" onPress={onClose}>
                取消
              </Button>
              <Button color="danger" size="sm" onPress={onConfirm}>
                确认还原
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
