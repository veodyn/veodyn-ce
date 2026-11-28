'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Rss } from 'lucide-react'
import { NoData } from '@/components/ui/no-data'
import { PageHeader } from '@/components/layout/page-header'
import { ItemsTable, type Column } from '@/components/shared/items-table'
import { ListToolbar } from '@/components/shared/list-toolbar'
import { TimeAgo } from '@/components/shared/time-ago'
import { ExpectedIntervalControl } from '@/components/captures/expected-interval-control'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { Slot, hasSlotContributor } from '@/features/slots'
import { cn } from '@/lib/utils'
import { deriveCaptureStatus, captureStatusBasis, CAPTURE_STATUS_META } from '@/lib/capture-status'
import { matchesSearch } from '@/lib/list-filter'
import { useCatalog } from '@/hooks/use-catalog'
import { useCaptures } from '@/hooks/use-captures'
import type { Dataset } from '@/types/catalog'
import type { Capture } from '@/types/capture'
import { PageContainer } from '@/components/layout/page-container'

function CaptureStatus({ status }: { status: Capture['status'] }) {
  const { label, Icon, text } = CAPTURE_STATUS_META[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', text)}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </span>
  )
}

function metricsColumn(datasetsByCapture: Map<string, Dataset[]>): Column<Capture>[] {
  if (!hasSlotContributor('captures.metrics')) return []
  return [
    {
      key: 'metrics',
      title: 'Metrics affected',
      render: (c) => (
        <Slot id="captures.metrics" props={{ datasets: datasetsByCapture.get(c.id) ?? [] }} fallback={null} />
      ),
    },
  ]
}

function buildColumns(datasetsByCapture: Map<string, Dataset[]>): Column<Capture>[] {
  return [
    {
      key: 'name',
      title: 'Capture',
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{c.name}</div>
          <div className="font-mono text-xs text-muted-foreground">{c.source}</div>
        </div>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      sortValue: (c) => CAPTURE_STATUS_META[deriveCaptureStatus(c)].label,
      render: (c) => (
        <div className="flex flex-col gap-0.5">
          <CaptureStatus status={deriveCaptureStatus(c)} />
          {captureStatusBasis(c) === 'reported' && (
            <span className="text-xs text-muted-foreground">as reported</span>
          )}
        </div>
      ),
    },
    {
      key: 'lastReceived',
      title: 'Last received',
      sortValue: (c) => c.lastReceivedAt,
      render: (c) => (
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          <TimeAgo date={c.lastReceivedAt} />
        </span>
      ),
    },
    {
      key: 'cadence',
      title: 'Cadence',
      sortValue: (c) => c.cadence,
      render: (c) => (
        <div className="flex flex-col items-start gap-0.5">
          {captureStatusBasis(c) === 'derived' ? (
            <span className="font-mono text-xs">
              {c.cadence}
              {c.cadenceSource === 'declared' && (
                <span className="ml-1.5 font-sans text-muted-foreground">expected</span>
              )}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              None declared, so age is not checked
            </span>
          )}
          <ExpectedIntervalControl capture={c} />
        </div>
      ),
    },
    {
      key: 'datasets',
      title: 'Datasets',
      render: (c) => {
        const datasets = datasetsByCapture.get(c.id) ?? []
        if (datasets.length === 0) {
          return <span className="font-mono text-xs tabular-nums text-muted-foreground">0</span>
        }
        return (
          <div className="flex flex-col gap-0.5">
            {datasets.map((d) => (
              <Link
                key={d.id}
                href={`/data/dataset/${d.id}`}
                className="text-xs text-foreground hover:text-primary hover:underline"
              >
                {d.name}
              </Link>
            ))}
          </div>
        )
      },
    },
    ...metricsColumn(datasetsByCapture),
  ]
}

export default function CapturesPage() {
  const { data: captures, isLoading, isError } = useCaptures()
  const { data: datasets } = useCatalog()
  const [search, setSearch] = useState('')

  const datasetsByCapture = new Map<string, Dataset[]>()
  for (const dataset of datasets ?? []) {
    const captureId = dataset.freshness.captureId
    if (!captureId) continue
    const list = datasetsByCapture.get(captureId)
    if (list) list.push(dataset)
    else datasetsByCapture.set(captureId, [dataset])
  }

  const allCaptures = useMemo(() => captures ?? [], [captures])
  const visible = useMemo(
    () =>
      allCaptures.filter((capture) =>
        matchesSearch(search, [
          capture.name,
          capture.source,
          capture.cadence,
          CAPTURE_STATUS_META[deriveCaptureStatus(capture)].label,
        ])
      ),
    [allCaptures, search]
  )

  return (
    <PageContainer>
      <PageHeader
        title="Captures"
        description="Scheduled queries that write into the warehouse, and whether each one delivered on time."
      />
      {isLoading ? (
        <SkeletonCard />
      ) : isError ? (
        <NoData
          message="Unable to load captures. The capture service may be unavailable."
          icon={<Rss className="mb-3 h-10 w-10 opacity-50" />}
        />
      ) : (
        <>
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchLabel="Search captures"
            placeholder="Search captures..."
            count={visible.length}
            noun="capture"
          />
          <div className="rounded-lg border bg-card">
            <ItemsTable
              columns={buildColumns(datasetsByCapture)}
              items={visible}
              rowKey={(c) => c.id}
              emptyMessage={
                allCaptures.length === 0
                  ? 'No captures configured.'
                  : 'No capture matches that search'
              }
            />
          </div>
        </>
      )}
    </PageContainer>
  )
}
