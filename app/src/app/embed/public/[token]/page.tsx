'use client'

import { use } from 'react'
import type { CSSProperties } from 'react'
import { Link2Off } from 'lucide-react'
import { VisualizationRenderer } from '@veodyn/viz/components/visualizations/visualization-renderer'
import { CHART_FILL_VAR } from '@veodyn/viz/components/visualizations/chart/chart-frame'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SkeletonCard } from '@/components/ui/skeleton-card'
import { usePublicVisualization } from '@/hooks/use-visualizations'
import { visualizationData } from '@veodyn/viz'
import { PUBLIC_VISUALIZATION_ID } from '@veodyn/viz/lib/public-visualization'
import { refreshIntervalMs } from '@veodyn/viz/embed/refresh'

function Unavailable() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6">
      <Card className="w-full">
        <CardHeader className="justify-items-center text-center">
          <Link2Off className="size-8 text-muted-foreground" aria-hidden="true" />
          <CardTitle>
            <h1 className="font-display text-2xl font-medium tracking-tight">
              This visualization is no longer available.
            </h1>
          </CardTitle>
          <CardDescription>The link may have been revoked.</CardDescription>
        </CardHeader>
      </Card>
    </div>
  )
}

const PARAMETER_PREFIX = 'p_'

function publicParameters(search: Record<string, string | string[] | undefined>): Record<string, string> | null {
  const parameters: Record<string, string> = Object.create(null)
  for (const [key, value] of Object.entries(search)) {
    if (!key.startsWith(PARAMETER_PREFIX) || value === undefined) continue
    if (Array.isArray(value)) return null
    parameters[key.slice(PARAMETER_PREFIX.length)] = value
  }
  return parameters
}

export default function PublicEmbedPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token } = use(params)
  const search = use(searchParams)
  const refresh = refreshIntervalMs(search.refresh)
  const parameters = publicParameters(search)
  const {
    data: payload,
    isLoading,
    isError,
  } = usePublicVisualization(parameters ? token : null, { refetchIntervalMs: refresh, parameters: parameters ?? undefined })

  if (isLoading || (payload?.data === null && payload.status === 'pending')) {
    return (
      <div className="p-4">
        <h1 className="sr-only">Loading this visualization</h1>
        <SkeletonCard lines={4} />
      </div>
    )
  }

  if (isError || !payload || (payload.data === null && payload.status === 'unavailable')) return <Unavailable />

  const data = visualizationData(payload.visualization.type, payload.data)
  if (!data) return <Unavailable />

  return (
    <div
      className="h-dvh w-full overflow-auto bg-background"
      style={{ [CHART_FILL_VAR]: '100dvh' } as CSSProperties}
    >
      <h1 className="sr-only">{payload.visualization.name || 'Shared visualization'}</h1>
      <VisualizationRenderer
        visualization={{
          ...payload.visualization,
          id: PUBLIC_VISUALIZATION_ID,
          created_at: '',
          updated_at: '',
        }}
        data={data}
        retrievedAt={payload.retrievedAt}
      />
    </div>
  )
}
