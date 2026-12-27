import { Button, Slider } from '@heroui/react'
import { Printer } from 'lucide-react'

import {
  CONTROL_BTN_CLASS,
  SIDEBAR_HEADING_CLASS,
  SIDEBAR_SECTION_CLASS,
  UI_ICON_CLASS,
  UI_ICON_STROKE,
} from '@/components/sidebar/ui-classes'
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
    <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="layout-settings-heading">
      <h2 id="layout-settings-heading" className={SIDEBAR_HEADING_CLASS}>
        排版设置
      </h2>

      <div className="space-y-3">
        {SLIDER_CONTROLS.map((ctrl) => {
          const currentValue = settings[ctrl.key]
          return (
            <div key={ctrl.key}>
              <div className="mb-1 flex items-center justify-between text-xs text-[var(--ui-ink-secondary)]">
                <span>{ctrl.label}</span>
                <span className="font-mono text-[var(--ui-ink-muted)] tabular-nums">
                  {ctrl.formatValue(currentValue)}
                </span>
              </div>
              <Slider
                size="sm"
                color="primary"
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
                  track: 'h-1 bg-[var(--ui-border-strong)]',
                  filler: 'bg-[var(--ui-accent)]',
                  thumb: 'size-3.5 bg-[var(--ui-accent)] after:bg-[var(--ui-accent)] shadow-none',
                }}
              />
            </div>
          )
        })}
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--ui-ink-secondary)]">
          <label htmlFor="brand-color-input">标题 / 岗位主色</label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--ui-ink-muted)] tabular-nums">
              {settings.brandColor}
            </span>
            <input
              id="brand-color-input"
              type="color"
              value={settings.brandColor}
              onChange={(event) => onUpdateSettings({ brandColor: event.target.value })}
              className="ui-color-input"
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--ui-ink-secondary)]">
          <label htmlFor="accent-color-input">学校标签强调色</label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--ui-ink-muted)] tabular-nums">
              {settings.accentColor}
            </span>
            <input
              id="accent-color-input"
              type="color"
              value={settings.accentColor}
              onChange={(event) => onUpdateSettings({ accentColor: event.target.value })}
              className="ui-color-input"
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
    <section className={SIDEBAR_SECTION_CLASS} aria-labelledby="export-tools-heading">
      <h2 id="export-tools-heading" className={SIDEBAR_HEADING_CLASS}>
        保存与导出
      </h2>
      <p className="m-0 mb-3 text-xs leading-relaxed text-[var(--ui-ink-muted)]">
        通过浏览器原生打印另存为 PDF，保留矢量文字、系统字体与可点击超链接
      </p>
      <Button
        fullWidth
        size="sm"
        variant="bordered"
        className={CONTROL_BTN_CLASS}
        startContent={<Printer className={UI_ICON_CLASS} strokeWidth={UI_ICON_STROKE} />}
        onPress={onPrintPdf}
      >
        打印 / 系统另存为 PDF
      </Button>
    </section>
  )
}
