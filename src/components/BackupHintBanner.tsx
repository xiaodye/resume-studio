import { Button } from '@heroui/react'
import { Download } from 'lucide-react'

import { CONTROL_BTN_CLASS, UI_ICON_CLASS, UI_ICON_STROKE } from '@/components/sidebar/ui-classes'

export interface BackupHintBannerProps {
  message: string
  onExportBackup: () => void
}

export function BackupHintBanner({ message, onExportBackup }: BackupHintBannerProps) {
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
