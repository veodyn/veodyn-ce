import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { mockDataReady } from '@/stores/mock-data-store'
import { server } from './msw/server'

configure({ asyncUtilTimeout: 10_000 })

beforeAll(() => mockDataReady)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  global.IntersectionObserver = class {
    readonly root = null
    readonly rootMargin = ''
    readonly thresholds: readonly number[] = []
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  if (typeof Element !== 'undefined') {
    Element.prototype.scrollIntoView = () => {}

    const realGetBoundingClientRect = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const height = 300
      if (this.hasAttribute('data-panel')) {
        const panels = Array.from(this.parentElement?.children ?? []).filter((el) =>
          el.hasAttribute('data-panel')
        )
        const index = panels.indexOf(this)
        const top = index * height
        return {
          width: 800,
          height,
          top,
          bottom: top + height,
          left: 0,
          right: 800,
          x: 0,
          y: top,
          toJSON() {
            return this
          },
        } as DOMRect
      }
      if (this.hasAttribute('data-separator')) {
        const siblings = Array.from(this.parentElement?.children ?? [])
        const panelsBefore = siblings
          .slice(0, siblings.indexOf(this))
          .filter((el) => el.hasAttribute('data-panel')).length
        const top = panelsBefore * height
        return {
          width: 800,
          height: 4,
          top,
          bottom: top + 4,
          left: 0,
          right: 800,
          x: 0,
          y: top,
          toJSON() {
            return this
          },
        } as DOMRect
      }
      return realGetBoundingClientRect.call(this)
    }
  }

})
