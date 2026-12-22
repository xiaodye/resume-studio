import { type Key } from 'react'

export function extractSingleKey(keys: 'all' | Set<Key>): string | null {
  if (keys === 'all') return null
  const first = keys.values().next().value
  return first !== undefined ? String(first) : null
}
