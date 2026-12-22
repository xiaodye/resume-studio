import rawCatalog from './logo-catalog.data.json'

import { type LogoAsset } from '@/domain/resume-schema'

export interface BuiltinLogoItem {
  key: string
  name: string
  keywords: string
  dataUrl: string
}

export const BUILTIN_LOGOS: readonly BuiltinLogoItem[] = rawCatalog as BuiltinLogoItem[]

const LOGO_BY_KEY = new Map<string, BuiltinLogoItem>(
  BUILTIN_LOGOS.map((item) => [item.key, item]),
)

export function findBuiltinLogoByKey(key: string): BuiltinLogoItem | null {
  return LOGO_BY_KEY.get(key) ?? null
}

export function resolveLogoImage(
  logo: LogoAsset,
  fallbackAlt = 'Logo',
): { src: string; alt: string } | null {
  if (!logo) return null
  if (logo.type === 'custom') {
    return {
      src: logo.dataUrl,
      alt: logo.name || fallbackAlt,
    }
  }
  const builtin = findBuiltinLogoByKey(logo.key)
  if (!builtin) return null
  return {
    src: builtin.dataUrl,
    alt: builtin.name,
  }
}

export function filterBuiltinLogos(query: string): BuiltinLogoItem[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return [...BUILTIN_LOGOS]
  return BUILTIN_LOGOS.filter((item) => {
    const haystack = `${item.name} ${item.keywords} ${item.key}`.toLowerCase()
    return haystack.includes(normalized)
  })
}
