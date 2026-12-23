import { getToastQueue } from '@heroui/react'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

if (typeof window !== 'undefined') {
  window.scrollTo = () => {}
}

afterEach(() => {
  cleanup()
  const queue = getToastQueue()
  for (const toast of Array.from(queue.visibleToasts)) {
    queue.close(toast.key)
  }
})
