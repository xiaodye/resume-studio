import {
  DEFAULT_SAMPLE_RESUME_TITLE,
  createDefaultResumeRecord,
  createDuplicateResumeTitle,
  createResumeId,
  deriveMigratedResumeTitle,
  normalizeResumeTitle,
  sortResumeRecordsByUpdatedAt,
} from '@/domain/resume-record'
import {
  type LayoutSettings,
  type ResumeDocument,
  type ResumeRecord,
  resumeRecordSchema,
  workspaceStoreSchema,
} from '@/domain/resume-schema'

import {
  type StorageAdapter,
  WORKSPACE_STORAGE_KEY,
  createBrowserLocalStorageAdapter,
} from './storage'

export interface CreateResumeInput {
  id?: string
  title?: string
  document?: ResumeDocument
  settings?: LayoutSettings
  createdAt?: string
  updatedAt?: string
}

export interface RepositoryHealth {
  degraded: boolean
  reason?: string
}

export interface RepositoryInitResult {
  initialized: boolean
  migratedLegacy: boolean
  degraded: boolean
  reason?: string
}

export interface ResumeRepository {
  initialize(): Promise<RepositoryInitResult>
  getHealth(): RepositoryHealth
  list(): Promise<ResumeRecord[]>
  get(id: string): Promise<ResumeRecord | null>
  create(input?: CreateResumeInput): Promise<ResumeRecord>
  save(record: ResumeRecord): Promise<ResumeRecord>
  rename(id: string, title: string): Promise<ResumeRecord | null>
  duplicate(id: string): Promise<ResumeRecord | null>
  remove(id: string): Promise<boolean>
}

export interface MemoryResumeRepositoryOptions {
  initialRecords?: ResumeRecord[]
  initialized?: boolean
  legacyStorage?: StorageAdapter
  now?: () => string
  degraded?: boolean
  degradedReason?: string
}

export interface IndexedDBResumeRepositoryOptions {
  dbName?: string
  indexedDB?: IDBFactory | null
  legacyStorage?: StorageAdapter
  now?: () => string
}

const DEFAULT_DB_NAME = 'resume-studio-db'
const DB_VERSION = 1
const RESUMES_STORE = 'resumes'
const META_STORE = 'meta'
const INITIALIZED_META_KEY = 'initialized'
const DEFAULT_DEGRADED_REASON =
  '浏览器本地存储不可用或写入失败，当前已降级为内存会话，刷新后数据不会保留，请及时导出 JSON 备份'

interface MetaRow {
  key: string
  value: boolean
}

function cloneRecord(record: ResumeRecord): ResumeRecord {
  return structuredClone(record)
}

function resolveInitialSeedRecord(
  legacyStorage: StorageAdapter | undefined,
  now: () => string,
): { record: ResumeRecord; migratedLegacy: boolean } {
  if (legacyStorage) {
    try {
      const raw = legacyStorage.getItem(WORKSPACE_STORAGE_KEY)
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw)
        const result = workspaceStoreSchema.safeParse(parsedJson)
        if (result.success) {
          const { document, settings, updatedAt } = result.data.draft
          const timestamp = updatedAt || now()
          const migrated = resumeRecordSchema.parse({
            id: createResumeId(),
            title: deriveMigratedResumeTitle(document),
            document,
            settings,
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          return { record: migrated, migratedLegacy: true }
        }
      }
    } catch {
      // Ignore corrupted or inaccessible legacy localStorage and seed default sample resume
    }
  }

  return {
    record: createDefaultResumeRecord({
      title: DEFAULT_SAMPLE_RESUME_TITLE,
      now: now(),
    }),
    migratedLegacy: false,
  }
}

function buildCreatedRecord(input: CreateResumeInput | undefined, now: () => string): ResumeRecord {
  const timestamp = now()
  return createDefaultResumeRecord({
    id: input?.id,
    title: input?.title,
    document: input?.document ? structuredClone(input.document) : undefined,
    settings: input?.settings ? structuredClone(input.settings) : undefined,
    createdAt: input?.createdAt ?? timestamp,
    updatedAt: input?.updatedAt ?? timestamp,
    now: timestamp,
  })
}

function buildDuplicatedRecord(source: ResumeRecord, now: () => string): ResumeRecord {
  const timestamp = now()
  return resumeRecordSchema.parse({
    id: createResumeId(),
    title: createDuplicateResumeTitle(source.title),
    document: structuredClone(source.document),
    settings: structuredClone(source.settings),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
}

function requireValidTitle(rawTitle: string): string {
  const normalized = normalizeResumeTitle(rawTitle)
  if (!normalized) {
    throw new Error('简历标题不能为空')
  }
  return normalized
}

export function createMemoryResumeRepository(
  options: MemoryResumeRepositoryOptions = {},
): ResumeRepository {
  const now = options.now ?? (() => new Date().toISOString())
  const records = new Map<string, ResumeRecord>()
  for (const record of options.initialRecords ?? []) {
    const validated = resumeRecordSchema.parse(record)
    records.set(validated.id, cloneRecord(validated))
  }

  let isInitialized = options.initialized ?? options.initialRecords !== undefined
  const degraded = options.degraded ?? false
  const degradedReason = degraded ? (options.degradedReason ?? DEFAULT_DEGRADED_REASON) : undefined

  return {
    async initialize(): Promise<RepositoryInitResult> {
      if (isInitialized) {
        return {
          initialized: true,
          migratedLegacy: false,
          degraded,
          reason: degradedReason,
        }
      }

      const { record, migratedLegacy } = resolveInitialSeedRecord(options.legacyStorage, now)
      records.set(record.id, cloneRecord(record))
      isInitialized = true
      return {
        initialized: true,
        migratedLegacy,
        degraded,
        reason: degradedReason,
      }
    },

    getHealth(): RepositoryHealth {
      return degraded ? { degraded: true, reason: degradedReason } : { degraded: false }
    },

    async list(): Promise<ResumeRecord[]> {
      return sortResumeRecordsByUpdatedAt(Array.from(records.values()).map(cloneRecord))
    },

    async get(id: string): Promise<ResumeRecord | null> {
      const found = records.get(id)
      return found ? cloneRecord(found) : null
    },

    async create(input?: CreateResumeInput): Promise<ResumeRecord> {
      const created = buildCreatedRecord(input, now)
      records.set(created.id, cloneRecord(created))
      return cloneRecord(created)
    },

    async save(record: ResumeRecord): Promise<ResumeRecord> {
      const validated = resumeRecordSchema.parse(record)
      records.set(validated.id, cloneRecord(validated))
      return cloneRecord(validated)
    },

    async rename(id: string, title: string): Promise<ResumeRecord | null> {
      const nextTitle = requireValidTitle(title)
      const existing = records.get(id)
      if (!existing) return null
      const updated: ResumeRecord = {
        ...cloneRecord(existing),
        title: nextTitle,
        updatedAt: now(),
      }
      records.set(id, cloneRecord(updated))
      return cloneRecord(updated)
    },

    async duplicate(id: string): Promise<ResumeRecord | null> {
      const existing = records.get(id)
      if (!existing) return null
      const duplicated = buildDuplicatedRecord(existing, now)
      records.set(duplicated.id, cloneRecord(duplicated))
      return cloneRecord(duplicated)
    },

    async remove(id: string): Promise<boolean> {
      return records.delete(id)
    },
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function transactionToPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

function openResumeDatabase(factory: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest
    try {
      request = factory.open(dbName, DB_VERSION)
    } catch (error) {
      reject(error)
      return
    }

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(RESUMES_STORE)) {
        db.createObjectStore(RESUMES_STORE, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
    request.onblocked = () => reject(new Error('IndexedDB open blocked'))
  })
}

function resolveDefaultIndexedDB(): IDBFactory | null {
  if (typeof globalThis === 'undefined') return null
  return 'indexedDB' in globalThis && globalThis.indexedDB ? globalThis.indexedDB : null
}

export function createIndexedDBResumeRepository(
  options: IndexedDBResumeRepositoryOptions = {},
): ResumeRepository {
  const dbName = options.dbName ?? DEFAULT_DB_NAME
  const factory = options.indexedDB !== undefined ? options.indexedDB : resolveDefaultIndexedDB()
  const legacyStorage = options.legacyStorage ?? createBrowserLocalStorageAdapter()
  const now = options.now ?? (() => new Date().toISOString())

  const memoryFallback = createMemoryResumeRepository({
    legacyStorage,
    now,
    initialized: false,
  })

  let dbPromise: Promise<IDBDatabase> | null = null
  let initPromise: Promise<RepositoryInitResult> | null = null
  let degraded = false
  let degradedReason: string | undefined

  const enterDegradedMode = () => {
    degraded = true
    degradedReason = DEFAULT_DEGRADED_REASON
    dbPromise = null
  }

  const getDatabase = async (): Promise<IDBDatabase | null> => {
    if (degraded || !factory) {
      if (!degraded) enterDegradedMode()
      return null
    }
    if (!dbPromise) {
      dbPromise = openResumeDatabase(factory, dbName)
    }
    try {
      return await dbPromise
    } catch {
      enterDegradedMode()
      return null
    }
  }

  const syncRecordToFallback = (record: ResumeRecord) => {
    void memoryFallback.save(record)
  }

  const readAllValidRecords = async (db: IDBDatabase): Promise<ResumeRecord[]> => {
    const tx = db.transaction(RESUMES_STORE, 'readonly')
    const rawItems = await requestToPromise<unknown[]>(tx.objectStore(RESUMES_STORE).getAll())
    await transactionToPromise(tx)
    const valid: ResumeRecord[] = []
    for (const item of rawItems) {
      const parsed = resumeRecordSchema.safeParse(item)
      if (parsed.success) {
        valid.push(cloneRecord(parsed.data))
        syncRecordToFallback(parsed.data)
      }
    }
    return sortResumeRecordsByUpdatedAt(valid)
  }

  return {
    initialize(): Promise<RepositoryInitResult> {
      if (initPromise) return initPromise

      initPromise = (async () => {
        const db = await getDatabase()
        if (!db) {
          const fallbackResult = await memoryFallback.initialize()
          return {
            ...fallbackResult,
            degraded: true,
            reason: degradedReason,
          }
        }

        try {
          const checkTx = db.transaction(META_STORE, 'readonly')
          const flag = await requestToPromise<MetaRow | undefined>(
            checkTx.objectStore(META_STORE).get(INITIALIZED_META_KEY),
          )
          await transactionToPromise(checkTx)

          if (flag?.value === true) {
            await readAllValidRecords(db)
            return {
              initialized: true,
              migratedLegacy: false,
              degraded: false,
            }
          }

          const { record, migratedLegacy } = resolveInitialSeedRecord(legacyStorage, now)
          const seedTx = db.transaction([RESUMES_STORE, META_STORE], 'readwrite')
          seedTx.objectStore(RESUMES_STORE).put(cloneRecord(record))
          seedTx
            .objectStore(META_STORE)
            .put({ key: INITIALIZED_META_KEY, value: true } satisfies MetaRow)
          await transactionToPromise(seedTx)
          syncRecordToFallback(record)

          return {
            initialized: true,
            migratedLegacy,
            degraded: false,
          }
        } catch {
          enterDegradedMode()
          const fallbackResult = await memoryFallback.initialize()
          return {
            ...fallbackResult,
            degraded: true,
            reason: degradedReason,
          }
        }
      })()

      return initPromise
    },

    getHealth(): RepositoryHealth {
      return degraded ? { degraded: true, reason: degradedReason } : { degraded: false }
    },

    async list(): Promise<ResumeRecord[]> {
      const db = await getDatabase()
      if (!db) return memoryFallback.list()
      try {
        return await readAllValidRecords(db)
      } catch {
        enterDegradedMode()
        return memoryFallback.list()
      }
    },

    async get(id: string): Promise<ResumeRecord | null> {
      const db = await getDatabase()
      if (!db) return memoryFallback.get(id)
      try {
        const tx = db.transaction(RESUMES_STORE, 'readonly')
        const raw = await requestToPromise<unknown>(tx.objectStore(RESUMES_STORE).get(id))
        await transactionToPromise(tx)
        if (!raw) return null
        const parsed = resumeRecordSchema.safeParse(raw)
        if (!parsed.success) return null
        syncRecordToFallback(parsed.data)
        return cloneRecord(parsed.data)
      } catch {
        enterDegradedMode()
        return memoryFallback.get(id)
      }
    },

    async create(input?: CreateResumeInput): Promise<ResumeRecord> {
      const created = buildCreatedRecord(input, now)
      syncRecordToFallback(created)
      const db = await getDatabase()
      if (!db) return cloneRecord(created)
      try {
        const tx = db.transaction(RESUMES_STORE, 'readwrite')
        tx.objectStore(RESUMES_STORE).put(cloneRecord(created))
        await transactionToPromise(tx)
        return cloneRecord(created)
      } catch {
        enterDegradedMode()
        return cloneRecord(created)
      }
    },

    async save(record: ResumeRecord): Promise<ResumeRecord> {
      const validated = resumeRecordSchema.parse(record)
      syncRecordToFallback(validated)
      const db = await getDatabase()
      if (!db) return cloneRecord(validated)
      try {
        const tx = db.transaction(RESUMES_STORE, 'readwrite')
        tx.objectStore(RESUMES_STORE).put(cloneRecord(validated))
        await transactionToPromise(tx)
        return cloneRecord(validated)
      } catch {
        enterDegradedMode()
        return cloneRecord(validated)
      }
    },

    async rename(id: string, title: string): Promise<ResumeRecord | null> {
      const nextTitle = requireValidTitle(title)
      const existing = await this.get(id)
      if (!existing) return null
      const updated: ResumeRecord = {
        ...existing,
        title: nextTitle,
        updatedAt: now(),
      }
      return this.save(updated)
    },

    async duplicate(id: string): Promise<ResumeRecord | null> {
      const existing = await this.get(id)
      if (!existing) return null
      const duplicated = buildDuplicatedRecord(existing, now)
      return this.save(duplicated)
    },

    async remove(id: string): Promise<boolean> {
      const existing = await this.get(id)
      if (!existing) return false
      await memoryFallback.remove(id)
      const db = await getDatabase()
      if (!db) return true
      try {
        const tx = db.transaction(RESUMES_STORE, 'readwrite')
        tx.objectStore(RESUMES_STORE).delete(id)
        await transactionToPromise(tx)
        return true
      } catch {
        enterDegradedMode()
        return true
      }
    },
  }
}

let browserRepositorySingleton: ResumeRepository | null = null

export function getDefaultBrowserResumeRepository(): ResumeRepository {
  if (!browserRepositorySingleton) {
    browserRepositorySingleton = createIndexedDBResumeRepository()
  }
  return browserRepositorySingleton
}
