import { createFileRoute } from '@tanstack/react-router'

import { ResumeWorkspaceApp } from '@/components/ResumeWorkspaceApp'

export const Route = createFileRoute('/')({
  ssr: false,
  component: HomePage,
})

function HomePage() {
  return <ResumeWorkspaceApp />
}
