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
import { useEffect, useMemo, useState } from 'react'

import { BUILTIN_LOGOS, filterBuiltinLogos } from '@/assets/logo-catalog'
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

export function LogoPickerModal({
  isOpen,
  targetLabel,
  currentLogo,
  encodeImage,
  onSelectLogo,
  onClose,
}: LogoPickerModalProps) {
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

  useEffect(() => {
    if (isOpen) {
      setQuery('')
      upload.clearError()
    }
  }, [isOpen])

  const filteredLogos = useMemo(() => filterBuiltinLogos(query), [query])
  const selectedBuiltinKey = currentLogo?.type === 'builtin' ? currentLogo.key : null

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
          <>
            <ModalHeader className="flex flex-col gap-1 text-[#192c3c]">
              <span>选择或替换公司 / 平台 Logo</span>
              <span className="text-xs font-normal text-[#617180]">
                当前修改位置：{targetLabel || '未命名经历'} · 共匹配 {filteredLogos.length} /{' '}
                {BUILTIN_LOGOS.length} 个内置 Logo
              </span>
            </ModalHeader>

            <ModalBody className="gap-4">
              {currentLogo?.type === 'custom' ? (
                <div className="flex items-center gap-3 rounded-lg border border-[#183e59]/30 bg-[#eaf3f8] px-3 py-2 text-xs text-[#183e59]">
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
                placeholder="输入中英文名称或关键词，如 腾讯 / ByteDance / GitHub"
                startContent={<Search className="size-4 text-[#667787]" />}
                value={query}
                onValueChange={setQuery}
                variant="bordered"
                isClearable
                onClear={() => setQuery('')}
              />

              {filteredLogos.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#c7d2dc] bg-[#f8fbfd] px-4 py-8 text-center">
                  <p className="m-0 text-sm font-medium text-[#192c3c]">
                    未找到匹配的公司 / 平台 Logo
                  </p>
                  <p className="m-0 mt-1 text-xs text-[#617180]">
                    可尝试更换中英文关键词，或点击下方「上传自定义 Logo」上传本地 JPG / PNG / WebP 图片。
                  </p>
                </div>
              ) : (
                <div className="grid max-h-[360px] grid-cols-3 gap-2.5 overflow-y-auto p-0.5 sm:grid-cols-5">
                  {filteredLogos.map((item) => {
                    const isSelected = selectedBuiltinKey === item.key
                    return (
                      <button
                        key={item.key}
                        type="button"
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
                            ? 'flex min-h-[86px] min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-[#183e59] bg-[#eaf3f8] px-2 py-2.5 text-center text-xs font-semibold text-[#183e59] shadow-[inset_0_0_0_1px_#183e59] transition-colors'
                            : 'flex min-h-[86px] min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-[#d3dde5] bg-white px-2 py-2.5 text-center text-xs font-medium text-[#192c3c] transition-colors hover:bg-[#f0f5f9]'
                        }
                      >
                        <img
                          src={item.dataUrl}
                          alt=""
                          aria-hidden="true"
                          className="h-8 w-16 object-contain"
                        />
                        <span className="line-clamp-2 break-words">{item.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {upload.error ? (
                <p role="alert" className="m-0 text-xs font-medium text-[#a8442f]">
                  {upload.error}
                </p>
              ) : null}
            </ModalBody>

            <ModalFooter className="flex items-center justify-between gap-3 border-t border-[#e5edf2]">
              <div className="flex items-center gap-2">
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
                  className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
                  startContent={<Upload className="size-3.5" />}
                  isLoading={upload.isProcessing}
                  onPress={upload.openFilePicker}
                >
                  上传自定义 Logo
                </Button>
                <span className="text-xs text-[#617180]">支持 JPG/PNG/WebP，4 MB 内</span>
              </div>

              <Button size="sm" variant="flat" onPress={onClose}>
                关闭
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
