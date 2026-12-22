import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'resume-studio',
    compatibilityDate: '2026-12-01',
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
    },
  },
})
