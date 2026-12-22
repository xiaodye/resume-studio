import { createFileRoute } from '@tanstack/react-router'

import { ResumeWorkspaceApp } from '@/components/ResumeWorkspaceApp'

export const Route = createFileRoute('/')({
  ssr: false,
  component: HomePage,
})

function HomePage() {
  const { workspaceOptions, onOpenExternalUrl, encodeImage, onPrint, onDownloadFile } =
    Route.useRouteContext()
  return (
    <ResumeWorkspaceApp
      storage={workspaceOptions?.storage}
      debounceMs={workspaceOptions?.debounceMs}
      onOpenExternalUrl={onOpenExternalUrl}
      encodeImage={encodeImage}
      onPrint={onPrint}
      onDownloadFile={onDownloadFile}
    />
  )
}
