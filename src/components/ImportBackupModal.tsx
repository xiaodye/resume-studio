import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { Download, Upload } from 'lucide-react'

import { type WorkspaceBackupSummary, formatBackupUpdatedAt } from '@/backup/json-backup'

export interface ImportBackupModalProps {
  summary: WorkspaceBackupSummary | null
  onClose: () => void
  onConfirm: () => void
  onExportBackup: () => void
}

export function ImportBackupModal({
  summary,
  onClose,
  onConfirm,
  onExportBackup,
}: ImportBackupModalProps) {
  return (
    <Modal
      isOpen={summary !== null}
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
              <Upload className="size-4 text-[#183e59]" />
              <span>导入 JSON 备份</span>
            </ModalHeader>
            <ModalBody className="gap-3">
              <p className="m-0 text-sm leading-relaxed text-[#354858]">
                即将用以下备份覆盖当前的简历内容与排版设置：
              </p>
              {summary ? (
                <div className="rounded-lg border border-[#d9e2e9] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#192c3c]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#617180]">简历姓名</span>
                    <span className="font-semibold">{summary.name}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#617180]">更新时间</span>
                    <span className="font-mono text-xs text-[#354858]">
                      {formatBackupUpdatedAt(summary.updatedAt)}
                    </span>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9e2e9] bg-[#f5f8fa] px-3 py-2.5">
                <span className="text-xs text-[#526575]">
                  覆盖操作无法撤销，建议先导出当前 JSON 备份。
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
              <Button
                size="sm"
                className="bg-[#183e59] font-semibold text-white"
                onPress={onConfirm}
              >
                确认导入
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
