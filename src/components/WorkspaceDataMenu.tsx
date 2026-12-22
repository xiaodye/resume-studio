import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  addToast,
} from '@heroui/react'
import { ChevronDown, Database, Download, RotateCcw, Upload } from 'lucide-react'
import { type ChangeEvent, useCallback, useRef, useState } from 'react'

import {
  type WorkspaceBackupSummary,
  buildBackupFilename,
  formatBackupUpdatedAt,
  parseWorkspaceBackupJson,
  readTextFile,
  serializeWorkspaceBackup,
  triggerJsonDownload,
} from '@/backup/json-backup'
import { type WorkspaceStoreData } from '@/domain/resume-schema'
import { type WorkspaceController, getActiveSnapshot } from '@/store/workspace-store'

export interface WorkspaceDataMenuProps {
  controller: WorkspaceController
  onDownloadFile?: (filename: string, content: string) => void
  onWorkspaceReplaced: () => void
  onBlurActiveElement: () => void
}

function BackupHintBanner({
  message,
  onExportBackup,
}: {
  message: string
  onExportBackup: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9e2e9] bg-[#f5f8fa] px-3 py-2.5">
      <span className="text-xs text-[#526575]">{message}</span>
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
  )
}

export function WorkspaceDataMenu({
  controller,
  onDownloadFile,
  onWorkspaceReplaced,
  onBlurActiveElement,
}: WorkspaceDataMenuProps) {
  const [isResetModalOpen, setIsResetModalOpen] = useState(false)
  const [pendingImport, setPendingImport] = useState<{
    workspace: WorkspaceStoreData
    summary: WorkspaceBackupSummary
  } | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const handleExportJsonBackup = useCallback(() => {
    onBlurActiveElement()
    controller.flush()
    const currentWorkspace = controller.store.state.workspace
    const filename = buildBackupFilename(getActiveSnapshot(currentWorkspace).document)
    const content = serializeWorkspaceBackup(currentWorkspace)
    if (onDownloadFile) {
      onDownloadFile(filename, content)
    } else {
      triggerJsonDownload(filename, content)
    }
    addToast({
      title: '已导出 JSON 备份',
      description: filename,
      color: 'success',
    })
  }, [controller, onBlurActiveElement, onDownloadFile])

  const handleImportFileChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    let rawText: string
    try {
      rawText = await readTextFile(file)
    } catch {
      addToast({
        title: '导入 JSON 备份失败',
        description: '无法读取所选文件，请重试。',
        color: 'danger',
      })
      return
    }

    const parsed = parseWorkspaceBackupJson(rawText)
    if (!parsed.ok) {
      addToast({
        title: '导入 JSON 备份失败',
        description: parsed.error,
        color: 'danger',
      })
      return
    }

    setPendingImport({ workspace: parsed.workspace, summary: parsed.summary })
  }, [])

  const handleConfirmImportBackup = useCallback(() => {
    if (!pendingImport) return
    onBlurActiveElement()
    const { workspace: nextWorkspace, summary } = pendingImport
    const persisted = controller.importWorkspace(nextWorkspace)
    onWorkspaceReplaced()
    setPendingImport(null)

    if (persisted) {
      addToast({
        title: '已导入 JSON 备份',
        description: `已恢复「${summary.name}」的简历内容与排版设置。`,
        color: 'success',
      })
    } else {
      addToast({
        title: '已导入备份，但未能写入本机存储',
        description: '当前仅在会话内生效，请及时导出 JSON 备份。',
        color: 'warning',
      })
    }
  }, [controller, onBlurActiveElement, onWorkspaceReplaced, pendingImport])

  const handleConfirmResetTemplate = useCallback(() => {
    onBlurActiveElement()
    const persisted = controller.resetToDefaultTemplate()
    onWorkspaceReplaced()
    setIsResetModalOpen(false)

    if (persisted) {
      addToast({
        title: '已还原原始模板',
        description: '简历内容已恢复为初始示例，当前排版设置已保留。',
        color: 'success',
      })
    } else {
      addToast({
        title: '已还原原始模板，但未能写入本机存储',
        description: '当前仅在会话内生效，请检查浏览器存储空间。',
        color: 'warning',
      })
    }
  }, [controller, onBlurActiveElement, onWorkspaceReplaced])

  return (
    <>
      <Dropdown classNames={{ content: 'no-print' }}>
        <DropdownTrigger>
          <Button
            size="sm"
            variant="bordered"
            className="border-[#c6d2dc] bg-white font-semibold text-[#192c3c]"
            startContent={<Database className="size-3.5" />}
            endContent={<ChevronDown className="size-3.5" />}
          >
            数据
          </Button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label="数据管理"
          onAction={(key) => {
            if (key === 'export') {
              handleExportJsonBackup()
            } else if (key === 'import') {
              importInputRef.current?.click()
            } else if (key === 'reset') {
              setIsResetModalOpen(true)
            }
          }}
        >
          <DropdownItem key="export" startContent={<Download className="size-4" />}>
            导出 JSON 备份
          </DropdownItem>
          <DropdownItem key="import" startContent={<Upload className="size-4" />}>
            导入 JSON 备份
          </DropdownItem>
          <DropdownItem
            key="reset"
            color="danger"
            className="text-danger"
            startContent={<RotateCcw className="size-4" />}
          >
            还原原始模板
          </DropdownItem>
        </DropdownMenu>
      </Dropdown>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择 JSON 备份文件"
        className="hidden"
        onChange={handleImportFileChange}
      />

      <Modal
        isOpen={isResetModalOpen}
        onOpenChange={(open) => {
          if (!open) setIsResetModalOpen(false)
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
                <BackupHintBanner
                  message="此操作无法撤销，建议先导出 JSON 备份。"
                  onExportBackup={handleExportJsonBackup}
                />
              </ModalBody>
              <ModalFooter className="flex items-center justify-end gap-2">
                <Button variant="bordered" size="sm" onPress={() => setIsResetModalOpen(false)}>
                  取消
                </Button>
                <Button color="danger" size="sm" onPress={handleConfirmResetTemplate}>
                  确认还原
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <Modal
        isOpen={pendingImport !== null}
        onOpenChange={(open) => {
          if (!open) setPendingImport(null)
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
                {pendingImport ? (
                  <div className="rounded-lg border border-[#d9e2e9] bg-[#f8fafc] px-3.5 py-2.5 text-sm text-[#192c3c]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#617180]">简历姓名</span>
                      <span className="font-semibold">{pendingImport.summary.name}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs text-[#617180]">更新时间</span>
                      <span className="font-mono text-xs text-[#354858]">
                        {formatBackupUpdatedAt(pendingImport.summary.updatedAt)}
                      </span>
                    </div>
                  </div>
                ) : null}
                <BackupHintBanner
                  message="覆盖操作无法撤销，建议先导出当前 JSON 备份。"
                  onExportBackup={handleExportJsonBackup}
                />
              </ModalBody>
              <ModalFooter className="flex items-center justify-end gap-2">
                <Button variant="bordered" size="sm" onPress={() => setPendingImport(null)}>
                  取消
                </Button>
                <Button
                  size="sm"
                  className="bg-[#183e59] font-semibold text-white"
                  onPress={handleConfirmImportBackup}
                >
                  确认导入
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  )
}
