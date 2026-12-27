import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@heroui/react'
import { Search, Upload } from 'lucide-react'
import { useState } from 'react'

import { BUILTIN_LOGOS, filterBuiltinLogos } from '@/assets/logo-catalog'
import { CONTROL_BTN_CLASS, UI_ICON_CLASS, UI_ICON_STROKE } from '@/components/sidebar/ui-classes'
import { type LogoAsset } from '@/domain/resume-schema'
import { type ImageEncoder, LOGO_MAX_SIDE } from '@/media/image-processor'
import { useImageUpload } from '@/media/use-image-upload'

export interface LogoPickerModalProps {
  isOpen: boolean
  targetLabel: string
  currentLogo: LogoAsset
  encodeImage?: ImageEncoder
  onSelectLogo: (logo: LogoAsset) => void
  onClose: () => void
}

const INPUT_CLASS_NAMES = {
  label: 'text-xs font-normal text-[var(--ui-ink-secondary)] pb-1',
  inputWrapper:
    'h-9 min-h-9 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] shadow-none hover:border-[var(--ui-ink-muted)] transition-colors duration-150',
  input: 'text-xs text-[var(--ui-ink)] placeholder:text-[var(--ui-ink-muted)]',
} as const

function LogoPickerModalContent({
  targetLabel,
  currentLogo,
  encodeImage,
  onSelectLogo,
  onClose,
}: Omit<LogoPickerModalProps, 'isOpen'>) {
  const [query, setQuery] = useState('')

  const upload = useImageUpload({
    maxSide: LOGO_MAX_SIDE,
    encodeImage,
    onSuccess: (dataUrl, file) => {
      const baseName = file.name.replace(/\.[^.]+$/, '') || targetLabel
      onSelectLogo({ type: 'custom', dataUrl, name: baseName })
      onClose()
    },
  })

  const filteredLogos = filterBuiltinLogos(query)
  const selectedBuiltinKey = currentLogo?.type === 'builtin' ? currentLogo.key : null

  return (
    <>
      <ModalHeader className="flex flex-col gap-1 text-base font-medium text-[var(--ui-ink)]">
        <span>选择或替换公司 / 平台 Logo</span>
        <span className="text-xs font-normal text-[var(--ui-ink-muted)]">
          当前位置：{targetLabel || '未命名经历'} · 匹配{' '}
          <span className="font-mono tabular-nums">
            {filteredLogos.length} / {BUILTIN_LOGOS.length}
          </span>{' '}
          个内置 Logo
        </span>
      </ModalHeader>

      <ModalBody className="gap-4">
        {currentLogo?.type === 'custom' ? (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--ui-accent)]/25 bg-[var(--ui-accent-soft)] px-3 py-2 text-xs text-[var(--ui-accent)]">
            <img
              src={currentLogo.dataUrl}
              alt={currentLogo.name || targetLabel}
              className="h-7 w-12 object-contain"
            />
            <span className="font-medium">
              当前已选：自定义 Logo{currentLogo.name ? `（${currentLogo.name}）` : ''}
            </span>
          </div>
        ) : null}

        <Input
          label="搜索公司或平台"
          labelPlacement="outside"
          placeholder="搜索腾讯、ByteDance、GitHub"
          startContent={<Search className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
          value={query}
          onValueChange={setQuery}
          variant="bordered"
          classNames={INPUT_CLASS_NAMES}
          isClearable
          onClear={() => setQuery('')}
        />

        {filteredLogos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--ui-border-strong)] bg-[var(--ui-surface-subtle)] px-4 py-8 text-center">
            <p className="m-0 text-sm font-medium text-[var(--ui-ink)]">
              未找到匹配的公司 / 平台 Logo
            </p>
            <p className="m-0 mt-1 text-xs text-[var(--ui-ink-muted)]">
              可更换中英文关键词，或点击下方「上传自定义 Logo」使用本地图片
            </p>
          </div>
        ) : (
          <div className="grid max-h-[364px] grid-cols-3 gap-2 overflow-y-auto px-0.5 pt-0.5 pb-2 sm:grid-cols-5">
            {filteredLogos.map((item) => {
              const isSelected = selectedBuiltinKey === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  title={item.name}
                  aria-pressed={isSelected}
                  onClick={() => {
                    onSelectLogo({
                      type: 'builtin',
                      key: item.key,
                      name: item.name,
                    })
                    onClose()
                  }}
                  className={
                    isSelected
                      ? 'flex min-h-20 min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] px-2 py-2 text-center text-xs font-medium text-[var(--ui-accent)] transition-colors duration-150'
                      : 'flex min-h-20 min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] px-2 py-2 text-center text-xs font-normal text-[var(--ui-ink)] transition-colors duration-150 hover:border-[var(--ui-border-strong)] hover:bg-[var(--ui-surface-subtle)]'
                  }
                >
                  <img
                    src={item.dataUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-8 w-16 object-contain"
                  />
                  <span className="line-clamp-2 leading-tight break-words">{item.name}</span>
                </button>
              )
            })}
          </div>
        )}

        {upload.error ? (
          <p role="alert" className="m-0 text-xs font-medium text-[var(--ui-danger)]">
            {upload.error}
          </p>
        ) : null}
      </ModalBody>

      <ModalFooter className="flex items-center justify-between gap-3 border-t border-[var(--ui-border)]">
        <div className="flex items-center gap-3">
          <input
            ref={upload.inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="上传自定义 Logo"
            className="hidden"
            onChange={upload.handleFileChange}
          />
          <Button
            size="sm"
            variant="bordered"
            className={CONTROL_BTN_CLASS}
            startContent={<Upload className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
            isLoading={upload.isProcessing}
            onPress={upload.openFilePicker}
          >
            上传自定义 Logo
          </Button>
          <span className="text-xs text-[var(--ui-ink-muted)] tabular-nums">
            JPG / PNG / WebP，4 MB 内
          </span>
        </div>

        <Button size="sm" variant="bordered" className={CONTROL_BTN_CLASS} onPress={onClose}>
          关闭
        </Button>
      </ModalFooter>
    </>
  )
}

export function LogoPickerModal({
  isOpen,
  targetLabel,
  currentLogo,
  encodeImage,
  onSelectLogo,
  onClose,
}: LogoPickerModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      size="2xl"
      scrollBehavior="inside"
      placement="center"
      classNames={{ backdrop: 'no-print', wrapper: 'no-print' }}
    >
      <ModalContent>
        {() => (
          <LogoPickerModalContent
            targetLabel={targetLabel}
            currentLogo={currentLogo}
            encodeImage={encodeImage}
            onSelectLogo={onSelectLogo}
            onClose={onClose}
          />
        )}
      </ModalContent>
    </Modal>
  )
}
