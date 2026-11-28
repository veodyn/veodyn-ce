import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { QueryResultData } from '../../types/viz-data'
import {
  EMPTY_QUERY_RESULT,
  needsQueryResult,
  PLUGIN_API_VERSION,
  registerVisualization,
  visualizationData,
} from './index'

const withRows: QueryResultData = {
  columns: [{ name: 'bikes', friendly_name: 'Bikes', type: 'integer' }],
  rows: [{ bikes: 7 }],
}
const noRows: QueryResultData = { columns: withRows.columns, rows: [] }

registerVisualization({
  apiVersion: PLUGIN_API_VERSION,
  type: 'TEST_DATALESS',
  displayName: 'Dataless',
  icon: () => null,
  defaultOptions: {},
  Renderer: () => null,
  needs: 'none',
})

describe('needsQueryResult', () => {
  it('is true for a core type, which is a view of its query rows', () => {
    expect(needsQueryResult('CHART')).toBe(true)
    expect(needsQueryResult('TABLE')).toBe(true)
  })

  it('is false for a type that declares it draws from something else', () => {
    expect(needsQueryResult('TEST_DATALESS')).toBe(false)
  })

  it('is true for a type this build does not have', () => {
    expect(needsQueryResult('NOT_REGISTERED')).toBe(true)
  })
})

describe('visualizationData', () => {
  describe('a type that needs its query result', () => {
    it('gets the result when there is one', () => {
      expect(visualizationData('CHART', withRows)).toBe(withRows)
    })

    it('gets null when there is none, so the surface shows its empty state', () => {
      expect(visualizationData('CHART', null)).toBeNull()
      expect(visualizationData('CHART', undefined)).toBeNull()
    })

    it('keeps an empty result unless the surface asked for rows', () => {
      expect(visualizationData('CHART', noRows)).toBe(noRows)
      expect(visualizationData('CHART', noRows, { requireRows: true })).toBeNull()
    })
  })

  describe('a type that does not', () => {
    it('gets an empty result rather than null when there is none', () => {
      expect(visualizationData('TEST_DATALESS', null)).toBe(EMPTY_QUERY_RESULT)
      expect(visualizationData('TEST_DATALESS', undefined)).toBe(EMPTY_QUERY_RESULT)
    })

    it('is not withheld by requireRows', () => {
      expect(visualizationData('TEST_DATALESS', noRows, { requireRows: true })).toBe(noRows)
      expect(visualizationData('TEST_DATALESS', null, { requireRows: true })).toBe(
        EMPTY_QUERY_RESULT
      )
    })

    it('still gets a real result when one exists, in case it wants it', () => {
      expect(visualizationData('TEST_DATALESS', withRows)).toBe(withRows)
    })
  })
})

describe('EMPTY_QUERY_RESULT', () => {
  it('cannot be written through', () => {
    expect(Object.isFrozen(EMPTY_QUERY_RESULT)).toBe(true)
    expect(Object.isFrozen(EMPTY_QUERY_RESULT.rows)).toBe(true)
    expect(Object.isFrozen(EMPTY_QUERY_RESULT.columns)).toBe(true)
  })
})

describe('every surface that mounts a visualization asks the gate', () => {
  const ROOT = process.cwd()

  function walk(dir: string): string[] {
    const found: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) found.push(...walk(full))
      else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) found.push(full)
    }
    return found
  }

  const MOUNT_SITES = walk(join(ROOT, 'src'))
    .filter((file) => readFileSync(file, 'utf8').includes('<VisualizationRenderer'))
    .map((file) => relative(ROOT, file).split(sep).join('/'))
    .sort()

  const RESOLVED_ELSEWHERE = [
    'src/components/dashboard/expanded-widget-dialog.tsx',
    'src/app/embed/public/[token]/page.tsx',
  ]

  const MINIMUM_MOUNT_SITES = 6

  it('finds the surfaces it is checking', () => {
    expect(MOUNT_SITES.length).toBeGreaterThanOrEqual(MINIMUM_MOUNT_SITES)
  })

  it.each(RESOLVED_ELSEWHERE)('still has %s to exempt', (file) => {
    expect(MOUNT_SITES).toContain(file)
  })

  it('has no surface deciding for itself whether a visualization may draw', () => {
    const deciding = MOUNT_SITES.filter(
      (file) =>
        !RESOLVED_ELSEWHERE.includes(file) && !readFileSync(join(ROOT, file), 'utf8').includes('visualizationData')
    )

    expect(deciding).toEqual([])
  })
})
