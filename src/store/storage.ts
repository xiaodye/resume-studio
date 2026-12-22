export const WORKSPACE_STORAGE_KEY = 'resume-studio:workspace:v1'

export interface StorageAdapter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function createBrowserLocalStorageAdapter(): StorageAdapter {
  return {
    getItem(key: string): string | null {
      if (typeof window === 'undefined') return null
      return window.localStorage.getItem(key)
    },
    setItem(key: string, value: string): void {
      if (typeof window === 'undefined') return
      window.localStorage.setItem(key, value)
    },
  }
}

export function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter & {
  snapshot(): Record<string, string>
} {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    getItem(key: string): string | null {
      return data.has(key) ? (data.get(key) ?? null) : null
    },
    setItem(key: string, value: string): void {
      data.set(key, value)
    },
    snapshot(): Record<string, string> {
      return Object.fromEntries(data.entries())
    },
  }
}
