import { fieldsFor, systemFieldsFor } from '@/lib/gbfs-fields'
import { missingRequired, toColumnMap } from '@/lib/gtfs-fields'
import type { EntityNeeds, FeedStandard, PublishedFeed, PublishedFeedInput } from '@/types/published-feed'

export interface FormValues {
  slug: string
  queryId: number | null
  needs: EntityNeeds
  standard: FeedStandard
  version: string
  entity: string
  staticGtfsRef: string
  systemInfo: Record<string, string>
  selection: Record<string, string | null>
  onError: PublishedFeedInput['onError']
  lastGoodMaxAgeSeconds: string
  retireOnFailure: boolean
  visibility: PublishedFeedInput['visibility']
}

const LANGUAGE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/

export function missingSystemFields(values: FormValues): string[] {
  if (values.standard !== 'gbfs') return []
  return systemFieldsFor(values.version).filter((field) => !values.systemInfo[field]?.trim())
}

function malformedLanguage(values: FormValues): boolean {
  const language = values.systemInfo.language?.trim()
  return values.standard === 'gbfs' && Boolean(language) && !LANGUAGE_PATTERN.test(language as string)
}

export function systemFieldErrors(values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of missingSystemFields(values)) errors[field] = 'This field is required.'
  if (malformedLanguage(values)) errors.language = 'Use a code like en or en-GB.'
  return errors
}

export function submitError(values: FormValues): string | null {
  if (values.needs.query && values.queryId == null) {
    return 'Pick a source query before publishing.'
  }
  const missing = values.needs.columnMap
    ? missingRequired(fieldsFor(values.standard, values.entity), values.selection)
    : []
  if (missing.length > 0) {
    return `Map every required field before publishing: ${missing.join(', ')}.`
  }
  if (!values.slug.trim()) return 'Give this feed an address before publishing.'
  if (values.needs.staticReference && !values.staticGtfsRef.trim()) {
    return 'A static GTFS reference is required.'
  }
  const missingSystem = missingSystemFields(values)
  if (missingSystem.length > 0) {
    return `Fill in every system field before publishing: ${missingSystem.join(', ')}.`
  }
  if (malformedLanguage(values)) {
    return 'The system language must be a code like en or en-GB.'
  }
  if (wouldServeARetainedArtifact(values)) {
    return (
      'This entity cannot be published with the served artifact retained: a retained artifact can ' +
      'keep serving something that has since been withdrawn. Choose Block and turn on retiring the ' +
      'served artifact when a publish fails.'
    )
  }
  return null
}

function wouldServeARetainedArtifact(values: FormValues): boolean {
  if (!values.needs.retirementOnFailure) return false
  return values.onError !== 'block' || !values.retireOnFailure
}

export function buildInput(values: FormValues, initial: PublishedFeed | undefined): PublishedFeedInput {
  const isGbfs = values.standard === 'gbfs'
  const systemInfo: Record<string, string> = {}
  if (isGbfs) {
    for (const field of systemFieldsFor(values.version)) {
      systemInfo[field] = values.systemInfo[field]?.trim() ?? ''
    }
  }

  return {
    slug: values.slug.trim(),
    queryId: values.needs.query ? values.queryId : null,
    standard: values.standard,
    version: values.version,
    entity: values.entity,
    staticGtfsRef: values.needs.staticReference ? values.staticGtfsRef.trim() : null,
    systemInfo: isGbfs ? systemInfo : null,
    sourceColumn: initial?.sourceColumn ?? null,
    columnMap: values.needs.columnMap
      ? toColumnMap(fieldsFor(values.standard, values.entity), values.selection)
      : {},
    onError: values.onError,
    lastGoodMaxAgeSeconds:
      values.onError === 'last_good' ? Number(values.lastGoodMaxAgeSeconds) : null,
    retireOnFailure: values.onError === 'last_good' ? false : values.retireOnFailure,
    visibility: values.visibility,
  }
}
