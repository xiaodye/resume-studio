import {
  RouterProvider,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, render, screen } from '@testing-library/react'

import { type ImageEncoder } from '@/media/image-processor'
import { type AppRouterContext, RootLayout } from '@/routes/__root'
import { Route as EditorRoute } from '@/routes/editor.$resumeId'
import { Route as IndexRoute } from '@/routes/index'
import { type ResumeRepository, createMemoryResumeRepository } from '@/store/resume-repository'
import { type StorageAdapter, createMemoryStorage } from '@/store/storage'

export interface RenderAppOptions {
  repository?: ResumeRepository
  storage?: StorageAdapter
  initialPath?: string
  debounceMs?: number
  now?: () => string
  onOpenExternalUrl?: (url: string) => void
  encodeImage?: ImageEncoder
  onPrint?: () => void
  onDownloadFile?: (filename: string, content: string) => void
}

function buildTestRouter(options: {
  repository: ResumeRepository
  initialPath: string
  debounceMs?: number
  now?: () => string
  onOpenExternalUrl?: (url: string) => void
  encodeImage?: ImageEncoder
  onPrint?: () => void
  onDownloadFile?: (filename: string, content: string) => void
}) {
  const testRootRoute = createRootRouteWithContext<AppRouterContext>()({
    component: RootLayout,
  })
  const testIndexRoute = createRoute({
    getParentRoute: () => testRootRoute,
    path: '/',
    component: IndexRoute.options.component,
  })
  const testEditorRoute = createRoute({
    getParentRoute: () => testRootRoute,
    path: '/editor/$resumeId',
    component: EditorRoute.options.component,
  })
  const testRouteTree = testRootRoute.addChildren([testIndexRoute, testEditorRoute])

  return createRouter({
    routeTree: testRouteTree,
    history: createMemoryHistory({ initialEntries: [options.initialPath] }),
    context: {
      repository: options.repository,
      debounceMs: options.debounceMs ?? 350,
      now: options.now,
      onOpenExternalUrl: options.onOpenExternalUrl,
      encodeImage: options.encodeImage,
      onPrint: options.onPrint,
      onDownloadFile: options.onDownloadFile,
    },
  })
}

function resolveTestRepository(options?: RenderAppOptions) {
  const storage = options?.storage ?? createMemoryStorage()
  const repository =
    options?.repository ??
    createMemoryResumeRepository({
      legacyStorage: storage,
      now: options?.now,
    })
  return { storage, repository }
}

export async function renderFullApp(options?: RenderAppOptions) {
  const { storage, repository } = resolveTestRepository(options)

  const router = buildTestRouter({
    repository,
    initialPath: options?.initialPath ?? '/',
    debounceMs: options?.debounceMs,
    now: options?.now,
    onOpenExternalUrl: options?.onOpenExternalUrl,
    encodeImage: options?.encodeImage,
    onPrint: options?.onPrint,
    onDownloadFile: options?.onDownloadFile,
  })

  await router.load()
  return {
    storage,
    repository,
    router,
    ...render(<RouterProvider router={router} />),
  }
}

export async function renderEditorApp(
  options?: Omit<RenderAppOptions, 'initialPath'> & { resumeId?: string },
) {
  const { storage, repository } = resolveTestRepository(options)

  await repository.initialize()
  let targetId = options?.resumeId
  if (!targetId) {
    const records = await repository.list()
    targetId = records[0]?.id
  }
  if (!targetId) {
    const created = await repository.create()
    targetId = created.id
  }

  const result = await renderFullApp({
    ...options,
    storage,
    repository,
    initialPath: `/editor/${targetId}`,
  })

  // Flush async repository load microtasks without relying on real timers (compatible with vi.useFakeTimers)
  for (let i = 0; i < 20; i += 1) {
    if (screen.queryByRole('article', { name: '可编辑简历' })) break
    await act(async () => {
      await Promise.resolve()
    })
  }
  screen.getByRole('article', { name: '可编辑简历' })

  return {
    ...result,
    resumeId: targetId,
  }
}
