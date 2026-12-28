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
import { type ChangeEvent, useRef, useState } from 'react'

import {
  type WorkspaceBackupSummary,
  buildBackupFilename,
  formatBackupUpdatedAt,
  parseWorkspaceBackupJson,
  readTextFile,
  serializeWorkspaceBackup,
  triggerJsonDownload,
} from '@/backup/json-backup'
import {
  CONTROL_BTN_CLASS,
  PRIMARY_BTN_CLASS,
  UI_ICON_CLASS,
  UI_ICON_INHERIT_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
import { type WorkspaceStoreData } from '@/domain/resume-schema'
import { type WorkspaceController, toWorkspaceStoreData } from '@/store/workspace-store'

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
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] px-3 py-2">
      <span className="text-xs text-[var(--ui-ink-secondary)]">{message}</span>
      <Button
        size="sm"
        variant="bordered"
        className={CONTROL_BTN_CLASS}
        startContent={<Download className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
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

  const handleExportJsonBackup = async () => {
    onBlurActiveElement()
    await controller.flush()
    const currentRecord = controller.store.state.record
    const filename = buildBackupFilename(currentRecord.document)
    const content = serializeWorkspaceBackup(toWorkspaceStoreData(currentRecord))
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
  }

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    let rawText: string
    try {
      rawText = await readTextFile(file)
    } catch {
      addToast({
        title: '导入 JSON 备份失败',
        description: '无法读取所选文件，请重试',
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
  }

  const handleConfirmImportBackup = async () => {
    if (!pendingImport) return
    onBlurActiveElement()
    const { workspace: nextWorkspace, summary } = pendingImport
    const persisted = await controller.importWorkspace(nextWorkspace)
    onWorkspaceReplaced()
    setPendingImport(null)

    if (persisted) {
      addToast({
        title: '已导入 JSON 备份',
        description: `已恢复「${summary.name}」的简历内容与排版设置`,
        color: 'success',
      })
    } else {
      addToast({
        title: '已导入备份，但未能写入本机存储',
        description: '当前仅在会话内生效，请及时导出 JSON 备份',
        color: 'warning',
      })
    }
  }

  const handleConfirmResetTemplate = async () => {
    onBlurActiveElement()
    const persisted = await controller.resetToDefaultTemplate()
    onWorkspaceReplaced()
    setIsResetModalOpen(false)

    if (persisted) {
      addToast({
        title: '已还原原始模板',
        description: '简历内容已恢复为初始示例，当前排版设置已保留',
        color: 'success',
      })
    } else {
      addToast({
        title: '已还原原始模板，但未能写入本机存储',
        description: '当前仅在会话内生效，请检查浏览器存储空间',
        color: 'warning',
      })
    }
  }

  return (
    <>
      <Dropdown classNames={{ content: 'no-print' }}>
        <DropdownTrigger>
          <Button
            size="sm"
            variant="bordered"
            className={`${CONTROL_BTN_CLASS} min-w-0 px-2.5 sm:px-3`}
            startContent={<Database className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            endContent={<ChevronDown className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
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
          <DropdownItem
            key="export"
            startContent={<Download className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          >
            导出 JSON 备份
          </DropdownItem>
          <DropdownItem
            key="import"
            startContent={<Upload className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          >
            导入 JSON 备份
          </DropdownItem>
          <DropdownItem
            key="reset"
            color="danger"
            className="text-danger"
            startContent={
              <RotateCcw className={UI_ICON_INHERIT_CLASS} strokeWidth={UI_ICON_STROKE} />
            }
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
              <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
                <RotateCcw
                  className="size-4 shrink-0 text-[var(--ui-danger)]"
                  strokeWidth={UI_ICON_STROKE}
                />
                <span>还原原始模板</span>
              </ModalHeader>
              <ModalBody className="gap-3">
                <p className="m-0 text-sm leading-relaxed text-[var(--ui-ink-secondary)]">
                  确认后将把当前简历内容恢复为初始示例模板（证件照与自定义 Logo
                  会一并清除），当前排版设置会保留。
                </p>
                <BackupHintBanner
                  message="此操作无法撤销，建议先导出 JSON 备份"
                  onExportBackup={handleExportJsonBackup}
                />
              </ModalBody>
              <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
                <Button
                  variant="bordered"
                  size="sm"
                  className={CONTROL_BTN_CLASS}
                  onPress={() => setIsResetModalOpen(false)}
                >
                  取消
                </Button>
                <Button
                  color="danger"
                  size="sm"
                  className="h-8 text-xs font-medium"
                  onPress={handleConfirmResetTemplate}
                >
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
              <ModalHeader className="flex items-center gap-2 text-base font-medium text-[var(--ui-ink)]">
                <Upload className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />
                <span>导入 JSON 备份</span>
              </ModalHeader>
              <ModalBody className="gap-3">
                <p className="m-0 text-sm leading-relaxed text-[var(--ui-ink-secondary)]">
                  即将用以下备份覆盖当前简历内容与排版设置：
                </p>
                {pendingImport ? (
                  <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-subtle)] px-3 py-2 text-sm text-[var(--ui-ink)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--ui-ink-muted)]">简历姓名</span>
                      <span className="text-xs font-medium">{pendingImport.summary.name}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--ui-ink-muted)]">更新时间</span>
                      <span className="font-mono text-xs text-[var(--ui-ink-secondary)] tabular-nums">
                        {formatBackupUpdatedAt(pendingImport.summary.updatedAt)}
                      </span>
                    </div>
                  </div>
                ) : null}
                <BackupHintBanner
                  message="覆盖操作无法撤销，建议先导出当前 JSON 备份"
                  onExportBackup={handleExportJsonBackup}
                />
              </ModalBody>
              <ModalFooter className="flex items-center justify-end gap-2 border-t border-[var(--ui-border)]">
                <Button
                  variant="bordered"
                  size="sm"
                  className={CONTROL_BTN_CLASS}
                  onPress={() => setPendingImport(null)}
                >
                  取消
                </Button>
                <Button size="sm" className={PRIMARY_BTN_CLASS} onPress={handleConfirmImportBackup}>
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
