'use client'

import { Card, CardContent } from '@/components/ui/card'
import { useAuthStore } from '@/stores/auth-store'
import { USE_REAL_API } from '@/services/redash/config'
import { SUBSECTION_HEADING } from '@/lib/section-heading'

function Detail({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-sm text-muted-foreground">{value}</dd>
      {hint != null && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function InstanceDetails() {
  const orgName = useAuthStore((s) => s.orgName)
  const orgSlug = useAuthStore((s) => s.orgSlug)

  const unknown = USE_REAL_API ? 'Not reported by this instance' : 'No backend connected'

  return (
    <Card>
      <CardContent className="space-y-4">
        <h3 className={SUBSECTION_HEADING}>General</h3>
        <dl className="space-y-4">
          <Detail
            label="Organization"
            value={orgName ?? unknown}
            hint="Set on the query service itself, and not editable from here."
          />
          {orgSlug != null && <Detail label="Slug" value={orgSlug} />}
        </dl>
      </CardContent>
    </Card>
  )
}
