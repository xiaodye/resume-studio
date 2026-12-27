export const SIDEBAR_SECTION_CLASS =
  'border-t border-[var(--ui-border)] py-4 first:border-t-0 first:pt-0'

export const SIDEBAR_HEADING_CLASS = 'm-0 mb-3 text-sm font-medium text-[var(--ui-ink)]'

export const SIDEBAR_HINT_CLASS = 'm-0 mt-2 text-xs leading-relaxed text-[var(--ui-ink-muted)]'

export const CONTROL_BTN_CLASS =
  'h-8 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-medium text-[var(--ui-ink)] hover:bg-[var(--ui-surface-subtle)] transition-colors duration-150'

export const DANGER_BTN_CLASS =
  'h-8 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-medium text-[var(--ui-ink-secondary)] hover:border-[var(--ui-danger)]/35 hover:bg-[var(--ui-danger-soft)] hover:text-[var(--ui-danger)] transition-colors duration-150'

export const PRIMARY_BTN_CLASS =
  'h-8 bg-[var(--ui-accent)] text-xs font-medium text-white hover:bg-[var(--ui-accent-hover)] transition-colors duration-150'

export const SIDEBAR_SELECT_CLASS_NAMES = {
  label: 'text-xs font-normal text-[var(--ui-ink-secondary)] pb-1.5',
  trigger:
    'h-8 min-h-8 border-[var(--ui-border-strong)] bg-[var(--ui-surface)] shadow-none hover:border-[var(--ui-ink-muted)] transition-colors duration-150',
  value: 'text-xs font-normal text-[var(--ui-ink)]',
  selectorIcon: 'text-[var(--ui-ink-muted)]',
} as const

export const UI_ICON_CLASS = 'size-4 shrink-0 text-[var(--ui-ink-muted)]'
export const UI_ICON_INHERIT_CLASS = 'size-4 shrink-0'
export const UI_ICON_STROKE = 1.5
