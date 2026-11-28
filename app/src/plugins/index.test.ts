import { execFileSync } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installsNoFeaturePackages } from '@/features'
import { registeredVisualizations } from '@veodyn/viz'
import { PLUGIN_PACKAGES, installedPluginNames, registerInstalledPlugins } from './index'

describe('installedPluginNames', () => {
  it('reads a comma-separated list, tolerating spacing', () => {
    expect(installedPluginNames('example')).toEqual(['example'])
    expect(installedPluginNames(' example , other ')).toEqual(['example', 'other'])
  })

  it('installs nothing when the variable is unset or empty', () => {
    expect(installedPluginNames(undefined)).toEqual([])
    expect(installedPluginNames('')).toEqual([])
    expect(installedPluginNames(' , ')).toEqual([])
  })
})

describe('registerInstalledPlugins', () => {
  afterEach(() => vi.restoreAllMocks())

  it('registers nothing on import, since the test env names no packages', () => {
    expect(registeredVisualizations().every((entry) => entry.origin === 'core')).toBe(true)
  })

  it('warns about an unknown package and carries on', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => registerInstalledPlugins(['not-a-package'])).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('not-a-package')
    expect(registeredVisualizations().every((entry) => entry.origin === 'core')).toBe(true)
  })

  it('registers a package it does contain', () => {
    registerInstalledPlugins(['example'])
    const plugins = registeredVisualizations().filter((entry) => entry.origin === 'plugin')
    expect(plugins.map((entry) => entry.plugin.type)).toContain('EXAMPLE_HELLO_PANEL')
  })

  it('throws rather than silently re-registering', () => {
    expect(() => registerInstalledPlugins(['example'])).toThrow(/already registered/)
  })

  it('names the example package, which the public build always carries', () => {
    expect(Object.keys(PLUGIN_PACKAGES)).toContain('example')
  })
})

describe.skipIf(!installsNoFeaturePackages())('tracked plugin packages', () => {
  it('tracks only the public plugin packages in git, regardless of what an overlay adds to disk', (ctx) => {
    try {
      execFileSync('git', ['rev-parse', '--is-inside-work-tree'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      })
    } catch {
      ctx.skip(
        'not a git work tree (an assembled overlay tree); this guard only applies to the repo itself'
      )
      return
    }

    const tracked = execFileSync('git', ['ls-files', 'src/plugins'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
    const trackedPackageDirs = new Set(
      tracked
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => line.split('/'))
        .filter((parts) => parts.length > 3)
        .map((parts) => parts[2])
    )
    expect([...trackedPackageDirs].sort()).toEqual(['example'])
  })
})
