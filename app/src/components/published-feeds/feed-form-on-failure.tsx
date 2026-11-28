'use client'

import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import { SUBSECTION_HEADING } from '@/lib/section-heading'
import type { PublishedFeedInput } from '@/types/published-feed'

interface OnFailureSectionProps {
  onError: PublishedFeedInput['onError']
  onOnErrorChange: (value: PublishedFeedInput['onError']) => void
  lastGoodMaxAgeSeconds: string
  onLastGoodMaxAgeSecondsChange: (value: string) => void
  ageError?: string | null
  retireOnFailure: boolean
  onRetireOnFailureChange: (value: boolean) => void
  mustRetire?: boolean
}

const RETAINED_ARTIFACT_IS_UNSAFE =
  'a retained artifact can keep serving something that has since been withdrawn'

function retirementConsequence(retireOnFailure: boolean, mustRetire: boolean): string {
  if (mustRetire) {
    return retireOnFailure
      ? `A failed publish attempt takes this feed dark: the artifact stops being served, and consumers get nothing until the next publish succeeds. This entity requires it, because ${RETAINED_ARTIFACT_IS_UNSAFE}.`
      : `This entity cannot be published this way: ${RETAINED_ARTIFACT_IS_UNSAFE}. Turn this on before publishing.`
  }
  return retireOnFailure
    ? 'A failed publish attempt takes this feed dark: the artifact stops being served, and consumers get nothing until the next publish succeeds. What an alerts feed wants, where a stale artifact is a wrong answer.'
    : 'A failed publish attempt is recorded and the artifact already serving stays up. What a vehicle-position feed usually wants, where slightly stale beats nothing at all.'
}

export function lastGoodAgeError(onError: PublishedFeedInput['onError'], raw: string): string | null {
  if (onError !== 'last_good') return null
  const trimmed = raw.trim()
  if (!trimmed) return 'A maximum age in seconds is required when serving the last known good artifact.'
  const age = Number(trimmed)
  if (!Number.isInteger(age) || age <= 0) {
    return 'The maximum age must be a whole number of seconds greater than zero.'
  }
  return null
}

export function OnFailureSection({
  onError,
  onOnErrorChange,
  lastGoodMaxAgeSeconds,
  onLastGoodMaxAgeSecondsChange,
  ageError,
  retireOnFailure,
  onRetireOnFailureChange,
  mustRetire = false,
}: OnFailureSectionProps) {
  const blockId = useId()
  const lastGoodId = useId()
  const ageId = useId()
  const retireId = useId()

  return (
    <div className="space-y-3">
      <h2 className={SUBSECTION_HEADING}>On failure</h2>
      <RadioGroup
        value={onError}
        onValueChange={(v) => v && onOnErrorChange(v as PublishedFeedInput['onError'])}
      >
        <div className="flex items-start gap-2">
          <RadioGroupItem value="block" id={blockId} className="mt-0.5" />
          <Label htmlFor={blockId} className="font-normal">
            Block: refuse to serve a bad read.
          </Label>
        </div>
        <div className="flex items-start gap-2">
          <RadioGroupItem value="last_good" id={lastGoodId} className="mt-0.5" />
          <Label htmlFor={lastGoodId} className="font-normal">
            Last known good: keep serving the last good artifact for a bounded age.
          </Label>
        </div>
      </RadioGroup>
      {onError === 'last_good' && (
        <div className="space-y-1">
          <Label htmlFor={ageId} required>Maximum age (seconds)</Label>
          <Input
            id={ageId}
            type="number"
            min={1}
            value={lastGoodMaxAgeSeconds}
            onChange={(e) => onLastGoodMaxAgeSecondsChange(e.target.value)}
            placeholder="300"
            required
            aria-required="true"
          />
          {ageError && (
            <p role="alert" className="text-sm text-destructive">
              {ageError}
            </p>
          )}
        </div>
      )}
      <div className="space-y-1 border-t border-border pt-3">
        {onError === 'last_good' ? (
          <p className="text-sm text-muted-foreground">
            Retiring the served artifact on failure is not offered in this mode: it would clear the
            artifact the maximum age above promises to keep serving, so the two cannot both apply.
            Choose Block to retire on failure instead.
            {mustRetire && ` This entity has no other option, because ${RETAINED_ARTIFACT_IS_UNSAFE}.`}
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <Switch
                id={retireId}
                checked={retireOnFailure}
                onCheckedChange={(checked) => onRetireOnFailureChange(Boolean(checked))}
                required={mustRetire}
              />
              <Label htmlFor={retireId} className="font-normal" required={mustRetire}>
                Retire the served artifact when a publish fails
              </Label>
            </div>
            <p className="text-sm text-muted-foreground">
              {retirementConsequence(retireOnFailure, mustRetire)}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
