'use client'

import type { HubCounter } from '@/types/catalog'
import { StatNumber } from '@/components/shared/stat-number'
import { Slot } from '@/features/slots'

function StaticCounter({ counter }: { counter: HubCounter }) {
  return (
    <StatNumber
      label={counter.label}
      value={counter.value}
      unit={counter.unit}
      delta={counter.delta}
      deltaUnit={counter.deltaUnit}
    />
  )
}

export function HubCounterRow({ counters }: { counters: HubCounter[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {counters.map((counter) =>
        counter.kpiId ? (
          <Slot
            key={counter.label}
            id="catalog.hubCounters"
            props={{ counter }}
            fallback={<StaticCounter counter={counter} />}
          />
        ) : (
          <StaticCounter key={counter.label} counter={counter} />
        )
      )}
    </div>
  )
}
