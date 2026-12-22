import { Button, Select, SelectItem, Switch } from '@heroui/react'
import { ImagePlus, Trash2 } from 'lucide-react'

import { resolveLogoImage } from '@/assets/logo-catalog'
import { extractSingleKey } from '@/components/sidebar/select-utils'
import { type ExperienceRef, type LogoTargetOption } from '@/domain/logo-targets'
import { type LayoutSettings } from '@/domain/resume-schema'
import { type ImageEncoder, PORTRAIT_MAX_SIDE } from '@/media/image-processor'
import { useImageUpload } from '@/media/use-image-upload'

export interface LogoPanelProps {
  options: LogoTargetOption[]
  selectedTargetKey: string | null
  onSelectTargetKey: (key: string) => void
  onOpenLogoPicker: (target: ExperienceRef) => void
  onRemoveLogo: (target: ExperienceRef) => void
}

export function LogoPanel({
  options,
  selectedTargetKey,
  onSelectTargetKey,
  onOpenLogoPicker,
  onRemoveLogo,
}: LogoPanelProps) {
  const activeOption =
    options.find((opt) => opt.compositeKey === selectedTargetKey) ?? options[0] ?? null
  const hasActiveLogo = activeOption ? resolveLogoImage(activeOption.logo) !== null : false

  return (
    <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="logo-tools-heading">
      <h2 id="logo-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
        公司 / 平台 Logo
      </h2>

      <Select
        size="sm"
        variant="bordered"
        label="修改位置"
        labelPlacement="outside"
        aria-label="选择 Logo 所在公司或平台"
        placeholder="暂无可配置 Logo 的经历"
        className="mb-2.5"
        isDisabled={options.length === 0}
        selectedKeys={activeOption ? new Set([activeOption.compositeKey]) : new Set()}
        onSelectionChange={(keys) => {
          const nextKey = extractSingleKey(keys)
          if (nextKey) onSelectTargetKey(nextKey)
        }}
      >
        {options.map((opt, idx) => (
          <SelectItem key={opt.compositeKey}>{`${idx + 1}. ${opt.label}`}</SelectItem>
        ))}
      </Select>

      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant="bordered"
          className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
          isDisabled={!activeOption}
          onPress={() => {
            if (activeOption) {
              onOpenLogoPicker({ section: activeOption.section, entryId: activeOption.entryId })
            }
          }}
        >
          选择 / 替换
        </Button>
        <Button
          size="sm"
          variant="bordered"
          color="danger"
          className="border-[#d3dde5] bg-white font-semibold"
          isDisabled={!activeOption || !hasActiveLogo}
          onPress={() => {
            if (activeOption) {
              onRemoveLogo({ section: activeOption.section, entryId: activeOption.entryId })
            }
          }}
        >
          删除 Logo
        </Button>
      </div>

      <p className="m-0 mt-2 text-xs leading-relaxed text-[#617180]">
        支持搜索 34 家主流公司与平台，也可点击纸面 Logo 槽直接替换或上传本地图片。
      </p>
    </section>
  )
}

export interface PortraitPhotoPanelProps {
  photoDataUrl: string | null
  settings: LayoutSettings
  encodeImage?: ImageEncoder
  onSetPhoto: (photoDataUrl: string | null) => void
  onSetShowPhoto: (show: boolean) => void
}

export function PortraitPhotoPanel({
  photoDataUrl,
  settings,
  encodeImage,
  onSetPhoto,
  onSetShowPhoto,
}: PortraitPhotoPanelProps) {
  const upload = useImageUpload({
    maxSide: PORTRAIT_MAX_SIDE,
    encodeImage,
    onSuccess: (dataUrl) => onSetPhoto(dataUrl),
  })

  return (
    <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="photo-tools-heading">
      <h2 id="photo-tools-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
        照片
      </h2>

      <input
        ref={upload.inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="上传证件照文件"
        className="hidden"
        onChange={upload.handleFileChange}
      />

      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant="bordered"
          className="border-[#d3dde5] bg-white font-semibold text-[#192c3c]"
          startContent={<ImagePlus className="size-3.5" />}
          isLoading={upload.isProcessing}
          onPress={upload.openFilePicker}
        >
          上传照片
        </Button>
        <Button
          size="sm"
          variant="bordered"
          color="danger"
          className="border-[#d3dde5] bg-white font-semibold"
          startContent={<Trash2 className="size-3.5" />}
          isDisabled={!photoDataUrl}
          onPress={() => {
            upload.clearError()
            onSetPhoto(null)
          }}
        >
          删除照片
        </Button>
      </div>

      <div className="mt-3">
        <Switch
          size="sm"
          isSelected={settings.showPhoto}
          onValueChange={onSetShowPhoto}
        >
          <span className="text-sm text-[#192c3c]">显示证件照</span>
        </Switch>
      </div>

      {upload.error ? (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#a8442f]">
          {upload.error}
        </p>
      ) : null}

      <p className="m-0 mt-2 text-xs leading-relaxed text-[#617180]">
        默认不含个人照片。上传 JPG/PNG/WebP 后仅在本机浏览器处理，不上传服务器。
      </p>
    </section>
  )
}
