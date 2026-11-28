import { describe, expect, it } from 'vitest'
import { isRecoverable, removalCopy, type LibraryKind } from './removal'

const ALL: LibraryKind[] = ['query', 'dashboard', 'kpi', 'report', 'snippet']

describe('removalCopy', () => {
  it('names the verb the backend actually performs', () => {
    expect(removalCopy('query', 'Weekly revenue').verb).toBe('Archive')
    expect(removalCopy('dashboard', 'Ops overview').verb).toBe('Archive')
    expect(removalCopy('kpi', 'On-time rate').verb).toBe('Delete')
    expect(removalCopy('report', 'Q3 board pack').verb).toBe('Delete')
    expect(removalCopy('snippet', 'last7d').verb).toBe('Delete')
  })

  it('quotes the object by name', () => {
    expect(removalCopy('kpi', 'On-time rate').title).toBe('Delete "On-time rate"?')
    expect(removalCopy('query', 'Weekly revenue').title).toBe('Archive "Weekly revenue"?')
  })

  it('falls back to the noun rather than quoting nothing', () => {
    expect(removalCopy('kpi', null).title).toBe('Delete KPI?')
    expect(removalCopy('query', undefined).title).toBe('Archive query?')
    expect(removalCopy('snippet', '').title).toBe('Delete snippet?')
  })

  it.each(ALL)('says something concrete about what %s removal costs', (kind) => {
    const { description } = removalCopy(kind, 'Something')
    expect(description.length).toBeGreaterThan(30)
    expect(description).toMatch(/\.$/)
  })

  it('promises restoration only where restoration exists', () => {
    for (const kind of ALL) {
      const { description } = removalCopy(kind, 'Something')
      expect(/restored? .*from the Archive tab/i.test(description)).toBe(isRecoverable(kind))
      expect(/cannot be undone/i.test(description)).toBe(!isRecoverable(kind))
    }
  })

  it('warns about all three things archiving a query destroys', () => {
    const { description } = removalCopy('query', 'Weekly revenue')
    expect(description).toMatch(/alerts/i)
    expect(description).toMatch(/schedule/i)
    expect(description).toMatch(/widgets/i)
    expect(description).toMatch(/do not come back/i)
  })

  it('warns that removal breaks a public link where one can exist', () => {
    expect(removalCopy('dashboard', 'Ops overview').description).toMatch(/public link/i)
    expect(removalCopy('report', 'Q3 board pack').description).toMatch(/public link/i)
  })
})

describe('isRecoverable', () => {
  it('matches what the two backends do', () => {
    expect(isRecoverable('query')).toBe(true)
    expect(isRecoverable('dashboard')).toBe(true)
    expect(isRecoverable('kpi')).toBe(false)
    expect(isRecoverable('report')).toBe(false)
    expect(isRecoverable('snippet')).toBe(false)
  })
})
