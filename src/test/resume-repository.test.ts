import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'

import { createDefaultWorkspaceData } from '@/domain/default-template'
import { DEFAULT_SAMPLE_RESUME_TITLE, createDefaultResumeRecord } from '@/domain/resume-record'
import {
  type ResumeRepository,
  createIndexedDBResumeRepository,
  createMemoryResumeRepository,
} from '@/store/resume-repository'
import { WORKSPACE_STORAGE_KEY, createMemoryStorage } from '@/store/storage'

function createSequentialClock(startIso = '2026-12-28T09:00:00.000Z') {
  let current = Date.parse(startIso)
  return () => {
    current += 1000
    return new Date(current).toISOString()
  }
}

describe.each([
  {
    name: 'MemoryResumeRepository',
    createRepo: (opts?: {
      legacyStorage?: ReturnType<typeof createMemoryStorage>
      now?: () => string
    }) => ({
      repo: createMemoryResumeRepository({
        legacyStorage: opts?.legacyStorage,
        now: opts?.now,
      }),
      reopen: null as null | (() => ResumeRepository),
    }),
  },
  {
    name: 'IndexedDBResumeRepository',
    createRepo: (opts?: {
      legacyStorage?: ReturnType<typeof createMemoryStorage>
      now?: () => string
    }) => {
      const idb = new IDBFactory()
      const dbName = `resume-studio-test-${Math.random().toString(36).slice(2)}`
      const make = () =>
        createIndexedDBResumeRepository({
          dbName,
          indexedDB: idb,
          legacyStorage: opts?.legacyStorage,
          now: opts?.now,
        })
      return {
        repo: make(),
        reopen: make,
      }
    },
  },
])('ResumeRepository contract ($name)', ({ createRepo }) => {
  it('seeds one default sample resume on fresh init and stays empty after deleting all resumes', async () => {
    const clock = createSequentialClock()
    const { repo, reopen } = createRepo({ now: clock })

    const initResult = await repo.initialize()
    expect(initResult.degraded).toBe(false)
    expect(initResult.migratedLegacy).toBe(false)

    const initialList = await repo.list()
    expect(initialList).toHaveLength(1)
    expect(initialList[0]!.title).toBe(DEFAULT_SAMPLE_RESUME_TITLE)
    expect(initialList[0]!.document.header.name).toEqual([{ type: 'text', text: '陈屿' }])

    // Deleting the last resume leaves 0 records
    const removed = await repo.remove(initialList[0]!.id)
    expect(removed).toBe(true)
    expect(await repo.list()).toEqual([])

    // Re-initializing (and reopening DB if persistent) must NOT re-seed sample resume
    await repo.initialize()
    expect(await repo.list()).toEqual([])

    if (reopen) {
      const reopened = reopen()
      await reopened.initialize()
      expect(await reopened.list()).toEqual([])
    }
  })

  it('migrates valid legacy v1 localStorage draft losslessly once and never overwrites later changes', async () => {
    const clock = createSequentialClock()
    const legacyWorkspace = createDefaultWorkspaceData('2026-12-20T08:30:00.000Z')
    legacyWorkspace.draft.document.header.name = [{ type: 'text', text: '陈思远' }]
    legacyWorkspace.draft.settings.fontSize = 10.4
    legacyWorkspace.draft.settings.brandColor = '#224466'

    const legacyStorage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: JSON.stringify({
        schemaVersion: 1,
        activeSlot: null,
        draft: legacyWorkspace.draft,
        slots: [null, null, null],
      }),
    })

    const { repo, reopen } = createRepo({ legacyStorage, now: clock })
    const initResult = await repo.initialize()
    expect(initResult.migratedLegacy).toBe(true)

    const migrated = await repo.list()
    expect(migrated).toHaveLength(1)
    expect(migrated[0]!.title).toBe('陈思远的简历')
    expect(migrated[0]!.updatedAt).toBe('2026-12-20T08:30:00.000Z')
    expect(migrated[0]!.document.header.name).toEqual([{ type: 'text', text: '陈思远' }])
    expect(migrated[0]!.settings.fontSize).toBe(10.4)
    expect(migrated[0]!.settings.brandColor).toBe('#224466')

    // Rename and remove the migrated record even though legacy localStorage still has old data
    const renamed = await repo.rename(migrated[0]!.id, '  春招投递版  ')
    expect(renamed?.title).toBe('春招投递版')
    await repo.remove(migrated[0]!.id)

    const checkRepo = reopen ? reopen() : repo
    const secondInit = await checkRepo.initialize()
    expect(secondInit.migratedLegacy).toBe(false)
    expect(await checkRepo.list()).toEqual([])
  })

  it('falls back to default sample resume when legacy localStorage JSON is corrupted', async () => {
    const legacyStorage = createMemoryStorage({
      [WORKSPACE_STORAGE_KEY]: '{"schemaVersion":1,"broken":true}',
    })
    const { repo } = createRepo({ legacyStorage, now: createSequentialClock() })

    const initResult = await repo.initialize()
    expect(initResult.migratedLegacy).toBe(false)
    const list = await repo.list()
    expect(list).toHaveLength(1)
    expect(list[0]!.title).toBe(DEFAULT_SAMPLE_RESUME_TITLE)
  })

  it('supports create, list ordered by updatedAt desc, save, rename validation, deep-clone duplicate, and persistence across reopen', async () => {
    const clock = createSequentialClock('2026-12-28T10:00:00.000Z')
    const { repo, reopen } = createRepo({ now: clock })
    await repo.initialize()

    const first = (await repo.list())[0]!
    const second = await repo.create({ title: '前端架构版' })

    // Second was created later so it appears first
    const ordered1 = await repo.list()
    expect(ordered1.map((r) => r.id)).toEqual([second.id, first.id])

    // Saving an edit to `first` bumps it to top
    const updatedFirst = {
      ...first,
      document: {
        ...first.document,
        header: {
          ...first.document.header,
          name: [{ type: 'text' as const, text: '更新后的姓名' }],
        },
      },
      updatedAt: clock(),
    }
    await repo.save(updatedFirst)

    const ordered2 = await repo.list()
    expect(ordered2.map((r) => r.id)).toEqual([first.id, second.id])
    expect(ordered2[0]!.document.header.name).toEqual([{ type: 'text', text: '更新后的姓名' }])

    // Rename trims whitespace and rejects blank title
    await expect(repo.rename(first.id, '   ')).rejects.toThrow()
    const renamed = await repo.rename(first.id, '  AI 应用版  ')
    expect(renamed?.title).toBe('AI 应用版')

    // Duplicate creates an isolated deep copy
    const copied = await repo.duplicate(first.id)
    expect(copied).not.toBeNull()
    expect(copied!.id).not.toBe(first.id)
    expect(copied!.title).toBe('AI 应用版 (副本)')
    expect(copied!.document.header.name).toEqual([{ type: 'text', text: '更新后的姓名' }])

    copied!.document.header.name = [{ type: 'text', text: '副本专属姓名' }]
    await repo.save(copied!)

    const originalAfterCopyEdit = await repo.get(first.id)
    expect(originalAfterCopyEdit?.document.header.name).toEqual([
      { type: 'text', text: '更新后的姓名' },
    ])

    // Verify full persistence after reopening IndexedDB
    if (reopen) {
      const reopened = reopen()
      await reopened.initialize()
      const persisted = await reopened.list()
      expect(persisted).toHaveLength(3)
      expect(persisted[0]!.id).toBe(copied!.id)
      expect(persisted[0]!.document.header.name).toEqual([{ type: 'text', text: '副本专属姓名' }])
      expect((await reopened.get(first.id))?.title).toBe('AI 应用版')
    }
  })
})

describe('IndexedDBResumeRepository resilience & degradation', () => {
  it('degrades gracefully to memory session when IndexedDB is unavailable', async () => {
    const repo = createIndexedDBResumeRepository({
      indexedDB: null,
      now: createSequentialClock(),
    })

    const initResult = await repo.initialize()
    expect(initResult.degraded).toBe(true)
    expect(repo.getHealth().degraded).toBe(true)

    const list = await repo.list()
    expect(list).toHaveLength(1)

    const created = await repo.create({ title: '内存模式简历' })
    expect((await repo.get(created.id))?.title).toBe('内存模式简历')
  })

  it('degrades gracefully when IndexedDB open fails and keeps session usable', async () => {
    const failingIdb = {
      open: () => {
        throw new DOMException('IndexedDB blocked in private mode', 'SecurityError')
      },
    } as unknown as IDBFactory

    const repo = createIndexedDBResumeRepository({
      indexedDB: failingIdb,
      now: createSequentialClock(),
    })

    const initResult = await repo.initialize()
    expect(initResult.degraded).toBe(true)
    expect(repo.getHealth().degraded).toBe(true)
    expect(await repo.list()).toHaveLength(1)
  })

  it('skips corrupted records stored directly in IndexedDB without crashing list() or get()', async () => {
    const idb = new IDBFactory()
    const dbName = `resume-studio-corrupt-${Math.random().toString(36).slice(2)}`
    const repo = createIndexedDBResumeRepository({
      dbName,
      indexedDB: idb,
      now: createSequentialClock(),
    })
    await repo.initialize()

    const validRecord = createDefaultResumeRecord({
      id: 'valid-1',
      title: '有效简历',
      now: '2026-12-28T11:00:00.000Z',
    })
    await repo.save(validRecord)

    // Inject a corrupted record directly into IndexedDB
    await new Promise<void>((resolve, reject) => {
      const req = idb.open(dbName, 1)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('resumes', 'readwrite')
        tx.objectStore('resumes').put({ id: 'corrupt-1', title: '', broken: true })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      req.onerror = () => reject(req.error)
    })

    const reopened = createIndexedDBResumeRepository({
      dbName,
      indexedDB: idb,
      now: createSequentialClock(),
    })
    await reopened.initialize()

    const list = await reopened.list()
    expect(list.some((r) => r.id === 'valid-1')).toBe(true)
    expect(list.some((r) => r.id === 'corrupt-1')).toBe(false)
    expect(await reopened.get('corrupt-1')).toBeNull()
  })

  it('degrades to memory session when a post-open IndexedDB write transaction fails and retains session data', async () => {
    const idb = new IDBFactory()
    const dbName = `resume-studio-write-fail-${Math.random().toString(36).slice(2)}`
    const originalOpen = idb.open.bind(idb)
    let failWrites = false

    const wrappedIdb = {
      open: (name: string, version?: number) => {
        const req = originalOpen(name, version)
        req.addEventListener('success', () => {
          const db = req.result
          const originalTx = db.transaction.bind(db)
          db.transaction = ((storeNames: string | Iterable<string>, mode?: IDBTransactionMode) => {
            if (failWrites && mode === 'readwrite') {
              throw new DOMException('QuotaExceededError', 'QuotaExceededError')
            }
            return originalTx(storeNames, mode)
          }) as typeof db.transaction
        })
        return req
      },
    } as unknown as IDBFactory

    const repo = createIndexedDBResumeRepository({
      dbName,
      indexedDB: wrappedIdb,
      now: createSequentialClock(),
    })

    await repo.initialize()
    expect(repo.getHealth().degraded).toBe(false)

    failWrites = true
    const created = await repo.create({ title: '写入失败降级测试' })
    expect(repo.getHealth().degraded).toBe(true)
    expect((await repo.get(created.id))?.title).toBe('写入失败降级测试')
    expect((await repo.list()).some((r) => r.id === created.id)).toBe(true)
  })
})
