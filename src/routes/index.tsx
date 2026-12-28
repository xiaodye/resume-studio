import { createFileRoute } from '@tanstack/react-router'

import { ResumeDashboardPage } from '@/components/ResumeDashboardPage'
import { getDefaultBrowserResumeRepository } from '@/store/resume-repository'

export const Route = createFileRoute('/')({
  ssr: false,
  component: DashboardRouteComponent,
})

function DashboardRouteComponent() {
  const { repository, onDownloadFile } = Route.useRouteContext()
  const activeRepository = repository ?? getDefaultBrowserResumeRepository()
  return <ResumeDashboardPage repository={activeRepository} onDownloadFile={onDownloadFile} />
}
