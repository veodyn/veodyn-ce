import { describe, expect, it } from 'vitest'
import {
  THEME_PREFERENCES,
  forcedTheme,
  isThemePreference,
  resolveTheme,
} from '@/lib/theme-preference'
import { STUB_REGISTRY } from '@/lib/theme-preference-fixtures'

describe('resolveTheme', () => {
  it('returns an explicit choice regardless of the OS', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('follows the OS when the choice is system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('isThemePreference', () => {
  it.each(THEME_PREFERENCES)('accepts %s', (value) => {
    expect(isThemePreference(value)).toBe(true)
  })

  it.each([['auto'], [''], ['DARK'], [null], [undefined], [1]])(
    'rejects %s, so a stale or hand-edited value cannot reach the app',
    (value) => {
      expect(isThemePreference(value)).toBe(false)
    },
  )
})

describe('forcedTheme', () => {
  it('forces an embedded widget light', () => {
    expect(forcedTheme('/embed/query/1')).toBe('light')
  })

  it.each([
    ['/beta', 'dark'],
    ['/beta/7', 'dark'],
    ['/alpha/42/paper', 'light'],
    ['/alpha/42/paper/', 'light'],
  ])('forces %s to %s from the rule a descriptor declares', (pathname, expected) => {
    expect(forcedTheme(pathname, STUB_REGISTRY)).toBe(expected)
  })

  it.each([['/betamax'], ['/alpha/42'], ['/alpha']])(
    'leaves %s to the reader, since no declared pattern matches it',
    (pathname) => {
      expect(forcedTheme(pathname, STUB_REGISTRY)).toBeNull()
    }
  )

  it.each([
    ['/'],
    ['/queries'],
    ['/reports/42'],
    ['/reports/publications'],
    ['/wallpaper'],
    ['/presentations'],
    ['/embedded'],
  ])('leaves %s to the reader', (pathname) => {
    expect(forcedTheme(pathname)).toBeNull()
  })
})

describe('forcedTheme against an empty registry', () => {
  it('still forces an embedded widget light', () => {
    expect(forcedTheme('/embed/query/1', {})).toBe('light')
  })

  it('no longer forces the print route, which reverts to the reader default', () => {
    expect(forcedTheme('/reports/42/print', {})).toBeNull()
  })

  it('no longer forces the wall or present routes, which revert to the reader default', () => {
    expect(forcedTheme('/wall', {})).toBeNull()
    expect(forcedTheme('/present/7', {})).toBeNull()
  })

  it('still leaves an ordinary route to the reader with the real registry', () => {
    expect(forcedTheme('/queries')).toBeNull()
  })
})

describe('forcedTheme for a path that could read as a public report', () => {
  it('leaves /reports/public/print to the reader with nothing claiming it', () => {
    expect(forcedTheme('/reports/public/print', {})).toBeNull()
  })
})
