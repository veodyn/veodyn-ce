export interface QuerySchedule {
  interval: number | null
  time: string | null
  day_of_week: string | null
  until: string | null
}

export interface ScheduledQuery {
  id: number
  name: string
  schedule: QuerySchedule | null
  retrieved_at: string
  user?: { name: string }
}

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY

function plural(count: number, unit: string): string {
  return count === 1 ? `every ${unit}` : `every ${count} ${unit}s`
}

export function describeSchedule(schedule: QuerySchedule | null): string {
  const interval = schedule?.interval
  if (!interval || interval <= 0) return 'not scheduled'

  const at = schedule?.time ? ` at ${schedule.time}` : ''

  if (interval % WEEK === 0) {
    const weeks = interval / WEEK
    const on = schedule?.day_of_week ? ` on ${schedule.day_of_week}` : ''
    return weeks === 1 ? `weekly${on}${at}` : `every ${weeks} weeks${on}${at}`
  }
  if (interval % DAY === 0) {
    const days = interval / DAY
    return days === 1 ? `daily${at}` : `every ${days} days${at}`
  }
  if (interval % HOUR === 0) return plural(interval / HOUR, 'hour')
  if (interval % MINUTE === 0) return plural(interval / MINUTE, 'minute')
  return plural(interval, 'second')
}

export function scheduleIntervalMs(schedule: QuerySchedule | null): number | null {
  const interval = schedule?.interval
  if (!interval || interval <= 0) return null
  return interval * 1000
}

export function isOverdue(query: ScheduledQuery, now: number = Date.now()): boolean {
  const period = scheduleIntervalMs(query.schedule)
  if (period === null) return false
  if (!query.retrieved_at) return true
  const last = new Date(query.retrieved_at).getTime()
  if (Number.isNaN(last)) return true
  return now - last > period * 2
}

export function hasExpired(schedule: QuerySchedule | null, now: number = Date.now()): boolean {
  if (!schedule?.until) return false
  const until = new Date(schedule.until).getTime()
  if (Number.isNaN(until)) return false
  return until < now
}

export function hasActiveSchedule(
  schedule: QuerySchedule | null | undefined,
  now: number = Date.now()
): boolean {
  const interval = schedule?.interval
  if (!schedule || !interval || interval <= 0) return false
  return !hasExpired(schedule, now)
}
