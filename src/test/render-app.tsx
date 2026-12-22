import {
  RouterProvider,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'

import { type AppRouterContext, RootLayout } from '@/routes/__root'
import { Route as IndexRoute } from '@/routes/index'
import { type StorageAdapter, createMemoryStorage } from '@/store/storage'

export interface RenderAppOptions {
  storage?: StorageAdapter
  debounceMs?: number
  onOpenExternalUrl?: (url: string) => void
}

export async function renderFullApp(options?: RenderAppOptions) {
  const storage = options?.storage ?? createMemoryStorage()
  const testRootRoute = createRootRouteWithContext<AppRouterContext>()({
    component: RootLayout,
  })
  const testIndexRoute = createRoute({
    getParentRoute: () => testRootRoute,
    path: '/',
    component: IndexRoute.options.component,
  })
  const testRouteTree = testRootRoute.addChildren([testIndexRoute])

  const router = createRouter({
    routeTree: testRouteTree,
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: {
      workspaceOptions: {
        storage,
        debounceMs: options?.debounceMs ?? 350,
      },
      onOpenExternalUrl: options?.onOpenExternalUrl,
    },
  })
  await router.load()
  return {
    storage,
    ...render(<RouterProvider router={router} />),
  }
}
