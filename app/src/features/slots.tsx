'use client'

import {
  Fragment,
  Suspense,
  createElement,
  lazy,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from 'react'
import { AppError, ErrorIds } from '@/lib/errorIds'
import { FEATURES } from './generated-registry'
import { enabledFeatures, featureList } from './index'
import { useOptionalConfig } from '@/components/config/config-provider'
import type {
  FeatureDescriptor,
  MultiSlotId,
  NavRowBadgeSlotId,
  SingleSlotId,
  SlotId,
  SlotLoader,
  SlotProps,
} from './types'

type Registry = Record<string, FeatureDescriptor>

interface ShellProps<Id extends SlotId> {
  slotProps: SlotProps[Id]
  fallback: ReactNode
}

type Shell<Id extends SlotId> = LazyExoticComponent<ComponentType<ShellProps<Id>>>

interface Contributor<Id extends SlotId> {
  featureId: string
  load: SlotLoader<Id>
}

const shells = new WeakMap<Registry, Map<string, Shell<SlotId>>>()

function contributorsFor<Id extends SlotId>(id: Id, registry: Registry): Contributor<Id>[] {
  const found: Contributor<Id>[] = []
  for (const feature of featureList(registry)) {
    const load = feature.slots?.[id]
    if (load) found.push({ featureId: feature.id, load })
  }
  return found
}

function contributorFor<Id extends SlotId>(id: Id, registry: Registry): Contributor<Id> | undefined {
  return contributorsFor(id, registry)[0]
}

function buildShell<Id extends SlotId>(id: Id, featureId: string, load: SlotLoader<Id>): Shell<Id> {
  return lazy(async () => {
    try {
      const { default: Contributed } = await load()
      return { default: ({ slotProps }: ShellProps<Id>) => <Contributed {...slotProps} /> }
    } catch (reason) {
      const error = new AppError(
        ErrorIds.SLOT_UNAVAILABLE,
        "A feature's slot component could not be loaded; the community fallback was rendered instead",
        { slot: id, feature: featureId, reason: String(reason) }
      )
      console.error(error.toLogLine())
      return { default: ({ fallback }: ShellProps<Id>) => <>{fallback}</> }
    }
  })
}

function shellFor<Id extends SlotId>(
  id: Id,
  contributor: Contributor<Id>,
  registry: Registry
): Shell<Id> {
  let byKey = shells.get(registry)
  if (!byKey) {
    byKey = new Map()
    shells.set(registry, byKey)
  }
  const key = `${id}\0${contributor.featureId}`
  const cached = byKey.get(key)
  if (cached) return cached as Shell<Id>

  const shell = buildShell(id, contributor.featureId, contributor.load)
  byKey.set(key, shell as Shell<SlotId>)
  return shell
}

function useSwitchedOn(registry: Registry): Registry {
  const config = useOptionalConfig()
  return config ? enabledFeatures(config, registry) : registry
}

export function hasSlotContributor(id: SlotId, registry: Registry = FEATURES): boolean {
  return contributorFor(id, registry) !== undefined
}

export function Slot<Id extends SingleSlotId | NavRowBadgeSlotId>({
  id,
  props,
  fallback,
  registry = FEATURES,
}: {
  id: Id
  props: SlotProps[Id]
  fallback: ReactNode
  registry?: Registry
}) {
  const switchedOn = useSwitchedOn(registry)
  const contributor = contributorFor(id, switchedOn)
  if (!contributor) return <>{fallback}</>
  const shell = shellFor(id, contributor, switchedOn)

  return <Suspense fallback={fallback}>{createElement(shell, { slotProps: props, fallback })}</Suspense>
}

export function SlotList<Id extends MultiSlotId>({
  id,
  props,
  registry = FEATURES,
}: {
  id: Id
  props: SlotProps[Id]
  registry?: Registry
}) {
  const switchedOn = useSwitchedOn(registry)
  const contributors = contributorsFor(id, switchedOn)
  if (contributors.length === 0) return null

  return (
    <>
      {contributors.map((contributor) => (
        <Fragment key={contributor.featureId}>
          <Suspense fallback={null}>
            {createElement(shellFor(id, contributor, switchedOn), {
              slotProps: props,
              fallback: null,
            })}
          </Suspense>
        </Fragment>
      ))}
    </>
  )
}
