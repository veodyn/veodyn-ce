import { AppError, ErrorIds } from '@/lib/errorIds'

const IDENTIFIER_PART = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/

const NUMERIC_TYPE =
  /^(?:u?int\d*|integer|tinyint|smallint|mediumint|bigint|float\d*|double(?: precision)?|decimal|numeric|number|real|u?serial\d*|bigserial|smallserial|money|fixed)$/

const DATE_TYPE = /^(?:date\d*|datetime\d*|timestamp(?: with(?:out)? time zone)?|smalldatetime)$/

const DATE_LITERAL = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?$/

const TYPE_WRAPPER = /^(?:nullable|lowcardinality)\((.*)\)$/

const NUL = String.fromCharCode(0)

export function sqlSafetyError(message: string, context: Record<string, unknown> = {}): AppError {
  return new AppError(ErrorIds.AI_SPEC_INVALID, message, context)
}

function forLog(value: unknown): string {
  const text = typeof value === 'string' ? value : String(value)
  return text.length > 80 ? `${text.slice(0, 80)}...` : text
}

export function isSafeSqlIdentifier(name: string, maxParts = 2): boolean {
  if (typeof name !== 'string' || name.length === 0) return false
  const parts = name.split('.')
  if (parts.length > maxParts) return false
  return parts.every((part) => IDENTIFIER_PART.test(part))
}

export function assertSafeSqlIdentifier(name: string, role: string, maxParts = 2): string {
  if (!isSafeSqlIdentifier(name, maxParts)) {
    throw sqlSafetyError(`Rejected an unsafe SQL identifier in the ${role} position: "${forLog(name)}"`, {
      role,
      value: forLog(name),
    })
  }
  return name
}

export function isNumericLiteral(value: string): boolean {
  return typeof value === 'string' && /^-?(?:\d+|\d*\.\d+)$/.test(value)
}

export function quoteSqlLiteral(value: string): string {
  if (typeof value !== 'string') {
    throw sqlSafetyError('Rejected a non-string SQL filter value', { value: forLog(value) })
  }
  if (value.includes(NUL)) {
    throw sqlSafetyError('Rejected a SQL filter value containing a NUL byte', { value: forLog(value) })
  }
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`
}

function baseSqlType(type: string): string {
  let normalised = typeof type === 'string' ? type.trim().toLowerCase() : ''
  for (let depth = 0; depth < 3; depth += 1) {
    const wrapped = TYPE_WRAPPER.exec(normalised)
    if (!wrapped) break
    normalised = wrapped[1].trim().toLowerCase()
  }
  return normalised.split('(')[0].trim()
}

export function isNumericSqlType(type: string): boolean {
  return NUMERIC_TYPE.test(baseSqlType(type))
}

export function isDateSqlType(type: string): boolean {
  return DATE_TYPE.test(baseSqlType(type))
}

export function isDateOnlySqlType(type: string): boolean {
  return /^date\d*$/.test(baseSqlType(type))
}

export function normalizeSqlDateLiteral(value: string): string | null {
  if (typeof value !== 'string') return null
  const match = DATE_LITERAL.exec(value.trim())
  if (!match) return null
  const [, date, time] = match
  if (time == null) return date
  return `${date} ${time.length === 5 ? `${time}:00` : time}`
}
