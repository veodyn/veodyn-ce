import type { FeatureDescriptor } from '@/features'

export const STUB_REGISTRY: Record<string, FeatureDescriptor> = {
  alpha: {
    id: 'alpha',
    nav: [],
    routes: [{ pattern: /^\/alpha\/[^/]+\/paper\/?$/, forcedTheme: 'light' }],
  },
  beta: {
    id: 'beta',
    nav: [],
    routes: [{ pattern: /^\/beta(\/|$)/, bareChrome: true, forcedTheme: 'dark' }],
  },
}
