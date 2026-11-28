import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/utils'
import type { Capture } from '@/types/capture'
import type { FeatureDescriptor } from '@/features/types'
import { ExpectedIntervalControl } from './expected-interval-control'

const ALERTS_INSTALLED: Record<string, FeatureDescriptor> = {
  alerts: { id: 'alerts', nav: [], routes: [] },
}

let mockRegistry: Record<string, FeatureDescriptor> = ALERTS_INSTALLED
vi.mock('@/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features')>()
  return {
    ...actual,
    hasFeature: (id: string) => actual.hasFeature(id, mockRegistry),
  }
})

afterEach(() => {
  mockRegistry = ALERTS_INSTALLED
})

const ARMED: Capture = {
  id: 'orders',
  name: 'Orders capture',
  source: 'clickhouse',
  cadence: 'every 5 min',
  cadenceSource: 'declared',
  expectedIntervalSeconds: 300,
  alertId: 42,
  lastReceivedAt: '2026-08-09T10:00:00Z',
  status: 'fresh',
  datasetCount: 3,
}

describe('ExpectedIntervalControl', () => {
  it('links an armed capture to the alert that pages for it', () => {
    renderWithProviders(<ExpectedIntervalControl capture={ARMED} />)

    expect(screen.getByRole('button', { name: /who is notified/i })).toHaveAttribute(
      'href',
      '/alerts/42'
    )
  })

  it('drops the link, and nothing else, on a build with no alerts package', () => {
    mockRegistry = {}

    renderWithProviders(<ExpectedIntervalControl capture={ARMED} />)

    expect(screen.queryByRole('button', { name: /who is notified/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /stop alerting/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /expected interval/i })).toBeInTheDocument()
  })
})
