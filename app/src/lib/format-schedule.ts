import { formatCalendarDate } from '@veodyn/viz/lib/format-datetime'
import { describeSchedule, hasExpired, type QuerySchedule } from '@/lib/query-schedule'

export type ScheduleState = 'set' | 'ended' | 'unset'

export interface ScheduleSummary {
  text: string
  state: ScheduleState
}

export function formatQuerySchedule(
  schedule: QuerySchedule | null | undefined,
  now: number = Date.now()
): ScheduleSummary {
  const interval = schedule?.interval
  if (!schedule || !interval || interval <= 0) {
    return { text: 'No refresh schedule', state: 'unset' }
  }

  if (hasExpired(schedule, now)) {
    return { text: `Schedule ended ${formatCalendarDate(schedule.until)}`, state: 'ended' }
  }

  return { text: `Refreshes ${describeSchedule(schedule)}`, state: 'set' }
}
