import {
  type RouterHistory,
  createRouter as createTanStackRouter,
} from '@tanstack/react-router'

import { type AppRouterContext } from './routes/__root'
import { routeTree } from './routeTree.gen'

export function getRouter(options?: {
  history?: RouterHistory
  context?: AppRouterContext
}) {
  const router = createTanStackRouter({
    routeTree,
    history: options?.history,
    context: options?.context ?? {},
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
