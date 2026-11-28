import { describe, expect, it } from 'vitest'
import { formatQuerySchedule } from '@/lib/format-schedule'
import type { QuerySchedule } from '@/lib/query-schedule'

const NOW = Date.parse('2026-07-27T12:00:00Z')

function schedule(partial: Partial<QuerySchedule>): QuerySchedule {
  return { interval: null, time: null, day_of_week: null, until: null, ...partial }
}

const DIALOG_INTERVALS: [number, string][] = [
  [60, 'Refreshes every minute'],
  [300, 'Refreshes every 5 minutes'],
  [600, 'Refreshes every 10 minutes'],
  [900, 'Refreshes every 15 minutes'],
  [1800, 'Refreshes every 30 minutes'],
  [3600, 'Refreshes every hour'],
  [7200, 'Refreshes every 2 hours'],
  [10800, 'Refreshes every 3 hours'],
  [21600, 'Refreshes every 6 hours'],
  [43200, 'Refreshes every 12 hours'],
]

const UNSET = { text: 'No refresh schedule', state: 'unset' }

describe('formatQuerySchedule', () => {
  it('names the absence when there is no schedule, rather than saying nothing', () => {
    expect(formatQuerySchedule(null, NOW)).toEqual(UNSET)
    expect(formatQuerySchedule(undefined, NOW)).toEqual(UNSET)
  })

  it('treats a zero or absent interval as unscheduled, which is how Redash spells never', () => {
    expect(formatQuerySchedule(schedule({ interval: 0 }), NOW)).toEqual(UNSET)
    expect(formatQuerySchedule(schedule({ interval: null }), NOW)).toEqual(UNSET)
    expect(formatQuerySchedule(schedule({ interval: 0, time: '06:00' }), NOW)).toEqual(UNSET)
  })

  it.each(DIALOG_INTERVALS)('reads %i seconds as its own phrase', (interval, expected) => {
    expect(formatQuerySchedule(schedule({ interval }), NOW)).toEqual({
      text: expected,
      state: 'set',
    })
  })

  it('reads the interval in seconds, not minutes', () => {
    expect(formatQuerySchedule(schedule({ interval: 900 }), NOW).text).toBe(
      'Refreshes every 15 minutes'
    )
    expect(formatQuerySchedule(schedule({ interval: 60 }), NOW).text).toBe(
      'Refreshes every minute'
    )
  })

  it('adds the time of day a daily schedule runs at', () => {
    expect(formatQuerySchedule(schedule({ interval: 86400, time: '06:00' }), NOW)).toEqual({
      text: 'Refreshes daily at 06:00',
      state: 'set',
    })
    expect(formatQuerySchedule(schedule({ interval: 86400, time: '23:30' }), NOW).text).toBe(
      'Refreshes daily at 23:30'
    )
    expect(formatQuerySchedule(schedule({ interval: 86400 }), NOW).text).toBe('Refreshes daily')
  })

  it('adds the day a weekly schedule runs on', () => {
    expect(
      formatQuerySchedule(
        schedule({ interval: 604800, time: '06:00', day_of_week: 'Monday' }),
        NOW
      )
    ).toEqual({ text: 'Refreshes weekly on Monday at 06:00', state: 'set' })
    expect(
      formatQuerySchedule(
        schedule({ interval: 604800, time: '06:00', day_of_week: 'Thursday' }),
        NOW
      ).text
    ).toBe('Refreshes weekly on Thursday at 06:00')
  })

  it('phrases an interval the dialog never offers in a unit a person uses', () => {
    expect(formatQuerySchedule(schedule({ interval: 4500 }), NOW).text).toBe(
      'Refreshes every 75 minutes'
    )
    expect(formatQuerySchedule(schedule({ interval: 45 }), NOW).text).toBe(
      'Refreshes every 45 seconds'
    )
    expect(formatQuerySchedule(schedule({ interval: 14400 }), NOW).text).toBe(
      'Refreshes every 4 hours'
    )
    expect(formatQuerySchedule(schedule({ interval: 172800, time: '06:00' }), NOW).text).toBe(
      'Refreshes every 2 days at 06:00'
    )
    expect(
      formatQuerySchedule(schedule({ interval: 1209600, day_of_week: 'Friday' }), NOW).text
    ).toBe('Refreshes every 2 weeks on Friday')
  })

  it('reports a schedule whose until has passed as ended, not as live', () => {
    expect(
      formatQuerySchedule(schedule({ interval: 900, until: '2026-07-01' }), NOW)
    ).toEqual({ text: 'Schedule ended 07/01/26', state: 'ended' })
  })

  it('keeps describing a schedule whose until is still ahead', () => {
    const ahead = formatQuerySchedule(schedule({ interval: 900, until: '2026-08-01' }), NOW)
    expect(ahead).toEqual({ text: 'Refreshes every 15 minutes', state: 'set' })
  })

  it('measures until against the clock it was handed, not a fixed date', () => {
    const ending = schedule({ interval: 3600, until: '2026-07-27' })
    expect(formatQuerySchedule(ending, Date.parse('2026-07-26T12:00:00Z')).state).toBe('set')
    expect(formatQuerySchedule(ending, Date.parse('2026-07-28T12:00:00Z')).state).toBe('ended')
  })

  it('falls back to describing the schedule when until is not a date', () => {
    expect(formatQuerySchedule(schedule({ interval: 3600, until: 'someday' }), NOW)).toEqual({
      text: 'Refreshes every hour',
      state: 'set',
    })
  })
})
