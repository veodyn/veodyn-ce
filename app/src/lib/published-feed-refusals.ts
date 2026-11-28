import { isAppError } from '@/lib/errorIds'
import { GTFS_FIELDS } from '@/lib/gtfs-fields'

const BINDING_INVALID_PREFIX = 'the column map cannot produce this feed: '
const KNOWN_FIELDS = new Set(GTFS_FIELDS.map((f) => f.name))

function splitBindingInvalid(message: string): { fieldErrors: Record<string, string>; formErrors: string[] } {
  const body = message.startsWith(BINDING_INVALID_PREFIX)
    ? message.slice(BINDING_INVALID_PREFIX.length)
    : message
  const fieldErrors: Record<string, string> = {}
  const formErrors: string[] = []
  for (const problem of body.split('; ')) {
    const quoted = [...problem.matchAll(/'([^']+)'/g)].map((m) => m[1])
    const field = quoted.find((name) => KNOWN_FIELDS.has(name))
    if (field) fieldErrors[field] = problem
    else formErrors.push(problem)
  }
  return { fieldErrors, formErrors }
}

export interface RefusalPlacement {
  fieldErrors: Record<string, string>
  formError: string | null
  message: string
}

export function placeRefusal(err: unknown, fallback: string): RefusalPlacement {
  const message = err instanceof Error ? err.message : fallback
  if (isAppError(err)) {
    const code = err.context.errorId
    if (code === 'VEODYN_PUBLISHED_FEED_SLUG_TAKEN') {
      return { fieldErrors: { slug: err.message }, formError: null, message }
    }
    if (code === 'VEODYN_PUBLISHED_FEED_QUERY_UNREADABLE') {
      return { fieldErrors: { query: err.message }, formError: null, message }
    }
    if (code === 'VEODYN_PUBLISHED_FEED_BINDING_INVALID') {
      const { fieldErrors, formErrors } = splitBindingInvalid(err.message)
      return { fieldErrors, formError: formErrors.length > 0 ? formErrors.join('; ') : null, message }
    }
  }
  return { fieldErrors: {}, formError: message, message }
}
