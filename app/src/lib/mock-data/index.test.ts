import { describe, expect, it } from 'vitest'
import { mockDashboards as neutralDashboards } from './packs/neutral'
import { mockDashboards } from './index'

describe('mock-data pack selector', () => {
  it('resolves to the neutral pack', () => {
    expect(mockDashboards).toEqual(neutralDashboards)
  })
})
