export interface QueryError {
  message: string
  detail: string | null
}

const CLICKHOUSE_PREFIX = /^Code:\s*\d+[.,]?\s*(?:DB::(?:Exception|ErrnoException):\s*)?/i
const VERSION_TAIL = /\s*\(version [^)]*(?:\([^)]*\)\s*)*\)\s*$/i

const MESSAGE_KEYS = ['exception', 'message', 'error', 'detail']

function fromRecord(record: Record<string, unknown>): string | null {
  for (const key of MESSAGE_KEYS) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return null
}

function extractEmbedded(text: string): string | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null

  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1))
    if (parsed != null && typeof parsed === 'object') {
      const found = fromRecord(parsed as Record<string, unknown>)
      if (found != null) return found
    }
  } catch {
  }

  for (const key of MESSAGE_KEYS) {
    const match = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text)
    if (match) {
      try {
        return JSON.parse(`"${match[1]}"`) as string
      } catch {
        return match[1]
      }
    }
  }
  return null
}

function tidy(message: string): string {
  return message.replace(CLICKHOUSE_PREFIX, '').replace(VERSION_TAIL, '').trim()
}

export function readQueryError(error: unknown): QueryError {
  const raw =
    error == null
      ? ''
      : typeof error === 'string'
        ? error
        : error instanceof Error
          ? error.message
          : typeof error === 'object'
            ? (fromRecord(error as Record<string, unknown>) ?? String(error))
            : String(error)

  const text = raw.trim()
  if (text === '') return { message: 'The query failed to run.', detail: null }

  const embedded = extractEmbedded(text)
  const message = tidy(embedded ?? text)
  if (message === '') return { message: text, detail: null }
  return { message, detail: message === text ? null : text }
}
