import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'resume-studio',
    compatibilityDate: '2026-12-22',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: '@tanstack/react-start/server-entry',
    assets: {
      notFoundHandling: 'single-page-application',
    },
    domains: ['resume.x-pages.cc.cd'],
    workersDev: false,
    previewUrls: false,
    observability: {
      enabled: true,
    },
  },
})
