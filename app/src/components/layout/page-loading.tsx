import { PageContainer, type PageWidth } from '@/components/layout/page-container'

export function PageLoading({
  width = 'full',
  rows = 6,
  label = 'Loading',
}: {
  width?: PageWidth
  rows?: number
  label?: string
}) {
  return (
    <PageContainer width={width}>
      <div role="status" aria-label={label} className="motion-safe:animate-pulse">
        <div className="mb-6 flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-48 rounded bg-muted" />
            <div className="h-4 w-72 rounded bg-muted/60" />
          </div>
          <div className="h-9 w-28 rounded-md bg-muted" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-4 flex-1 rounded bg-muted" />
              <div className="h-4 w-24 rounded bg-muted/60" />
              <div className="h-4 w-16 rounded bg-muted/40" />
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  )
}
