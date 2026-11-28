'use client'

import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { RedashAxisOptions } from '@/services/redash/types'

interface ChartYAxisOptionsProps {
  chartType: string
  yAxis: RedashAxisOptions[]
  indexed: boolean
  stacking: string
  onUpdateAxis: (patch: Partial<RedashAxisOptions>) => void
  onIndexedChange: (checked: boolean) => void
}

export function ChartYAxisOptions({
  chartType,
  yAxis,
  indexed,
  stacking,
  onUpdateAxis,
  onIndexedChange,
}: ChartYAxisOptionsProps) {
  const logScaleId = useId()
  const indexToId = useId()

  return (
    <div className="space-y-1 border rounded p-2">
      <div className="text-xs font-medium text-muted-foreground">Y axis</div>
      <div className="flex items-center gap-2 text-sm">
        <Checkbox
          id={logScaleId}
          checked={yAxis[0]?.type === 'logarithmic'}
          onCheckedChange={(checked) => onUpdateAxis({ type: checked ? 'logarithmic' : 'linear' })}
          disabled={indexed}
        />
        <Label htmlFor={logScaleId}>Log scale</Label>
      </div>
      <div className="flex gap-1">
        <Input
          type="number"
          placeholder="min"
          value={yAxis[0]?.rangeMin ?? ''}
          onChange={(e) => onUpdateAxis({ rangeMin: e.target.value === '' ? undefined : Number(e.target.value) })}
          className="flex-1 min-w-0 h-7 text-xs"
          disabled={indexed}
        />
        <Input
          type="number"
          placeholder="max"
          value={yAxis[0]?.rangeMax ?? ''}
          onChange={(e) => onUpdateAxis({ rangeMax: e.target.value === '' ? undefined : Number(e.target.value) })}
          className="flex-1 min-w-0 h-7 text-xs"
          disabled={indexed}
        />
      </div>
      {indexed && (
        <p className="text-xs text-muted-foreground">
          Log scale and range are not available on an indexed chart: it always renders on a linear scale with an
          automatic range.
        </p>
      )}
      {chartType !== 'scatter' && (
        <div className="flex items-center gap-2 text-sm">
          <Checkbox
            id={indexToId}
            checked={indexed}
            onCheckedChange={onIndexedChange}
            disabled={stacking !== 'disabled'}
          />
          <Label htmlFor={indexToId}>Index to 100</Label>
        </div>
      )}
      {chartType !== 'scatter' && stacking !== 'disabled' && (
        <p className="text-xs text-muted-foreground">
          Index to 100 is not available while stacking is on.
        </p>
      )}
    </div>
  )
}
