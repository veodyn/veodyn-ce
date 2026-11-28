import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { Slot, hasSlotContributor } from './slots'
import { COUNTER, DASHBOARD, DATASET, featureWith } from './slots.test-helpers'
import type { SingleSlotId, SlotProps } from './types'
import type { HubCounter } from '@/types/catalog'

describe('Slot', () => {
  it('renders the fallback, and enters no loader at all, when nothing contributes', () => {
    const otherSlot = vi.fn(async () => ({ default: () => <span>other slot</span> }))
    const registry = { alerts: featureWith('alerts', { 'catalog.hubCounters': otherSlot }) }

    render(
      <Slot
        id="home.notableChanges"
        props={{}}
        fallback={<span>community strip</span>}
        registry={registry}
      />
    )

    expect(screen.getByText('community strip')).toBeInTheDocument()
    expect(otherSlot).not.toHaveBeenCalled()
    expect(hasSlotContributor('home.notableChanges', registry)).toBe(false)
  })

  it('renders the contributed component, with the slot props, when a feature fills it', async () => {
    const registry = {
      kpis: featureWith('kpis', {
        'catalog.hubCounters': async () => ({
          default: ({ counter }: { counter: HubCounter }) => (
            <span>enterprise tile for {counter.label}</span>
          ),
        }),
      }),
    }

    render(
      <Slot
        id="catalog.hubCounters"
        props={{ counter: COUNTER }}
        fallback={<span>static counter</span>}
        registry={registry}
      />
    )

    expect(
      await screen.findByText('enterprise tile for On-time performance')
    ).toBeInTheDocument()
    expect(screen.queryByText('static counter')).not.toBeInTheDocument()
    expect(hasSlotContributor('catalog.hubCounters', registry)).toBe(true)
  })

  it('renders the fallback, and does not throw, when the contributed loader rejects', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const registry = {
      kpis: featureWith('kpis', {
        'home.notableChanges': () => Promise.reject(new Error('no chunk')),
      }),
    }

    render(
      <Slot
        id="home.notableChanges"
        props={{}}
        fallback={<span>community strip</span>}
        registry={registry}
      />
    )

    await waitFor(() => {
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('E_SLOT_001'))
    })
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('home.notableChanges'))
    expect(screen.getByText('community strip')).toBeInTheDocument()

    logged.mockRestore()
  })

  it('takes the first contributor in registry order when two features fill one slot', async () => {
    const registry = {
      zebra: featureWith('zebra', {
        'home.notableChanges': async () => ({ default: () => <span>from zebra</span> }),
      }),
      alpha: featureWith('alpha', {
        'home.notableChanges': async () => ({ default: () => <span>from alpha</span> }),
      }),
    }

    render(<Slot id="home.notableChanges" props={{}} fallback={null} registry={registry} />)

    expect(await screen.findByText('from alpha')).toBeInTheDocument()
  })

  it('enters a contributor loader once, however many times the surface renders', async () => {
    const load = vi.fn(async () => ({ default: () => <span>loaded once</span> }))
    const registry = { kpis: featureWith('kpis', { 'home.notableChanges': load }) }
    const element = (
      <Slot id="home.notableChanges" props={{}} fallback={null} registry={registry} />
    )

    const { rerender } = render(element)
    expect(await screen.findByText('loaded once')).toBeInTheDocument()
    rerender(element)
    render(element)

    expect(await screen.findAllByText('loaded once')).toHaveLength(2)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('reports no contributor for a slot no installed feature fills', () => {
    expect(hasSlotContributor('home.notableChanges', {})).toBe(false)
  })
})

const SINGLE_EMPTY: { [Id in SingleSlotId]: SlotProps[Id] } = {
  'home.notableChanges': {},
  'home.aiDigest': {},
  'home.reviewQueue': {},
  'catalog.hubCounters': { counter: COUNTER },
  'dashboard.annotationSuggest': { dashboardId: 17, widgetId: 4 },
  'dashboard.viewActions': { dashboard: DASHBOARD },
  'captures.metrics': { datasets: [] },
  'publishedFeed.tokenPanel': { slug: 'vehicles-live' },
  'publishedFeed.blockedAttribution': { slug: 'vehicles-live', attemptId: 1 },
  'publishedFeed.schedule': { slug: 'vehicles-live' },
  'publishedFeed.deleteNotice': { slug: 'vehicles-live' },
  'dataset.records': { dataset: DATASET },
  'dataset.headerActions': { dataset: DATASET },
  'chat.starters': { onPick: () => undefined, disabled: false },
}

describe('a single slot with no contributor', () => {
  it.each(Object.keys(SINGLE_EMPTY) as SingleSlotId[])(
    '%s renders its fallback and nothing else, and throws nothing',
    (id) => {
      const props = SINGLE_EMPTY[id] as SlotProps[SingleSlotId]

      const { container } = render(<Slot id={id} props={props} fallback={null} registry={{}} />)

      expect(container).toBeEmptyDOMElement()
      expect(hasSlotContributor(id, {})).toBe(false)
    }
  )
})
