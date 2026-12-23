import { Button, Slider } from '@heroui/react'
import { Printer } from 'lucide-react'

import { LAYOUT_SETTING_BOUNDS, type LayoutSettings } from '@/domain/resume-schema'

interface SliderControlConfig {
  key: 'fontSize' | 'lineHeight' | 'paraGap' | 'marginX' | 'marginY'
  label: string
  min: number
  max: number
  step: number
  formatValue: (value: number) => string
}

const SLIDER_CONTROLS: readonly SliderControlConfig[] = [
  {
    key: 'fontSize',
    label: '正文字号',
    min: LAYOUT_SETTING_BOUNDS.fontSize.min,
    max: LAYOUT_SETTING_BOUNDS.fontSize.max,
    step: 0.1,
    formatValue: (v) => `${v.toFixed(1)} pt`,
  },
  {
    key: 'lineHeight',
    label: '行距',
    min: LAYOUT_SETTING_BOUNDS.lineHeight.min,
    max: LAYOUT_SETTING_BOUNDS.lineHeight.max,
    step: 0.01,
    formatValue: (v) => v.toFixed(2),
  },
  {
    key: 'paraGap',
    label: '要点间距',
    min: LAYOUT_SETTING_BOUNDS.paraGap.min,
    max: LAYOUT_SETTING_BOUNDS.paraGap.max,
    step: 0.2,
    formatValue: (v) => `${v.toFixed(1)} pt`,
  },
  {
    key: 'marginX',
    label: '左右页边距',
    min: LAYOUT_SETTING_BOUNDS.marginX.min,
    max: LAYOUT_SETTING_BOUNDS.marginX.max,
    step: 0.5,
    formatValue: (v) => `${Number.isInteger(v) ? v : v.toFixed(1)} mm`,
  },
  {
    key: 'marginY',
    label: '上下页边距',
    min: LAYOUT_SETTING_BOUNDS.marginY.min,
    max: LAYOUT_SETTING_BOUNDS.marginY.max,
    step: 0.5,
    formatValue: (v) => `${Number.isInteger(v) ? v : v.toFixed(1)} mm`,
  },
]

export interface LayoutSettingsPanelProps {
  settings: LayoutSettings
  onUpdateSettings: (patch: Partial<LayoutSettings>) => void
}

export function LayoutSettingsPanel({ settings, onUpdateSettings }: LayoutSettingsPanelProps) {
  return (
    <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="layout-settings-heading">
      <h2 id="layout-settings-heading" className="m-0 mb-3 text-[15px] font-bold text-[#192c3c]">
        排版设置
      </h2>

      <div className="space-y-3.5">
        {SLIDER_CONTROLS.map((ctrl) => {
          const currentValue = settings[ctrl.key]
          return (
            <div key={ctrl.key}>
              <div className="mb-1 flex items-center justify-between text-xs text-[#192c3c]">
                <span>{ctrl.label}</span>
                <span className="font-mono text-[#547184] tabular-nums">
                  {ctrl.formatValue(currentValue)}
                </span>
              </div>
              <Slider
                size="sm"
                aria-label={ctrl.label}
                minValue={ctrl.min}
                maxValue={ctrl.max}
                step={ctrl.step}
                value={currentValue}
                onChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val
                  if (typeof next === 'number') {
                    onUpdateSettings({ [ctrl.key]: next })
                  }
                }}
                classNames={{
                  filler: 'bg-[#183e59]',
                  thumb: 'bg-[#183e59] after:bg-[#183e59]',
                }}
              />
            </div>
          )
        })}
      </div>

      <div className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#192c3c]">
          <label htmlFor="brand-color-input">标题 / 岗位主色</label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[#547184]">{settings.brandColor}</span>
            <input
              id="brand-color-input"
              type="color"
              value={settings.brandColor}
              onChange={(event) => onUpdateSettings({ brandColor: event.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-[#c7d2dc] bg-white p-0.5"
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#192c3c]">
          <label htmlFor="accent-color-input">学校标签强调色</label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[#547184]">{settings.accentColor}</span>
            <input
              id="accent-color-input"
              type="color"
              value={settings.accentColor}
              onChange={(event) => onUpdateSettings({ accentColor: event.target.value })}
              className="h-7 w-10 cursor-pointer rounded border border-[#c7d2dc] bg-white p-0.5"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

export interface ExportPdfPanelProps {
  onPrintPdf: () => void
}

export function ExportPdfPanel({ onPrintPdf }: ExportPdfPanelProps) {
  return (
    <section className="border-t border-[#d9e2e9] py-4" aria-labelledby="export-tools-heading">
      <h2 id="export-tools-heading" className="m-0 mb-2 text-[15px] font-bold text-[#192c3c]">
        保存与导出
      </h2>
      <p className="m-0 mb-3 text-xs leading-relaxed text-[#617180]">
        使用浏览器原生打印 / 系统另存为
        PDF，零外部字体包袱，保留高清矢量文字、原版系统字体与可点击超链接。
      </p>
      <Button
        fullWidth
        size="sm"
        className="bg-[#183e59] font-semibold text-white"
        startContent={<Printer className="size-4" />}
        onPress={onPrintPdf}
      >
        打印 / 系统另存为 PDF
      </Button>
    </section>
  )
}
