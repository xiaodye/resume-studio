import { HeroUIProvider, ToastProvider } from '@heroui/react'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'

import { type ImageEncoder } from '@/media/image-processor'
import { type ResumeRepository } from '@/store/resume-repository'

import appCss from '../styles.css?url'

export interface AppRouterContext {
  repository?: ResumeRepository
  debounceMs?: number
  now?: () => string
  onOpenExternalUrl?: (url: string) => void
  encodeImage?: ImageEncoder
  onPrint?: () => void
  onDownloadFile?: (filename: string, content: string) => void
}

export const Route = createRootRouteWithContext<AppRouterContext>()({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: '简历工坊 · Resume Studio',
      },
    ],
    links: [
      {
        rel: 'icon',
        href: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Crect width=%2232%22 height=%2232%22 rx=%226%22 fill=%22%23183e59%22/%3E%3Ctext x=%2216%22 y=%2222%22 text-anchor=%22middle%22 fill=%22white%22 font-size=%2218%22 font-weight=%22700%22%3E简%3C/text%3E%3C/svg%3E',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  component: RootLayout,
  shellComponent: RootDocument,
})

export function RootLayout() {
  return (
    <HeroUIProvider locale="zh-CN">
      <ToastProvider placement="top-center" regionProps={{ className: 'no-print' }} />
      <Outlet />
    </HeroUIProvider>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
