import { execFileSync } from 'node:child_process'
import { sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from './generated-registry'
import { FILES, PACKAGES, code, importsIn, offendersIn } from './feature-boundary-scan'

describe('feature descriptor import boundary', () => {
  it('every descriptor file imports only lucide-react or a path inside its own package (or ../types)', () => {
    const offences = FILES.flatMap((file) =>
      offendersIn(file, code(file)).map((specifier) => `${file}: ${specifier}`)
    )
    expect(offences).toEqual([])
  })
})

function isPlainDataObject(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  if ('$$typeof' in value) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

describe('feature descriptor export shape', () => {
  it('every package exports exactly one binding, named descriptor, and it is a plain object', async () => {
    for (const pkg of PACKAGES) {
      const featureModule = (await import(`./${pkg}/index.ts`)) as Record<string, unknown>
      expect(Object.keys(featureModule), `${pkg}/index.ts must export exactly one binding, named descriptor`).toEqual(
        ['descriptor']
      )
      expect(
        isPlainDataObject(featureModule.descriptor),
        `${pkg}'s descriptor export must be a plain data object, not a React component wrapper or other special value`
      ).toBe(true)
    }
  })

  it('tells a descriptor from a React wrapper and from a class instance', () => {
    expect(isPlainDataObject({ id: 'alpha', nav: [], routes: [] })).toBe(true)
    expect(isPlainDataObject({ $$typeof: Symbol.for('react.memo'), type: () => null })).toBe(false)
    expect(isPlainDataObject(new (class Descriptor {})())).toBe(false)
    expect(isPlainDataObject([{ id: 'alpha' }])).toBe(false)
  })
})

describe('feature descriptor import boundary, self-checks', () => {
  it('scans exactly the packages the registry installed', () => {
    expect(PACKAGES).toEqual(Object.keys(FEATURES).sort())
  })

  it('every package present contributes source files to the guard', () => {
    const silent = PACKAGES.filter((pkg) => FILES.filter((f) => f.startsWith(`${pkg}${sep}`)).length === 0)
    expect(silent, 'a package the guard scans no files for is a package with no boundary').toEqual([])
  })

  it('reads an import as an import and an identifier as an identifier', () => {
    expect(importsIn("import { Bell } from 'lucide-react'")).toEqual(['lucide-react'])
    expect(importsIn("import type { FeatureDescriptor } from '../types'")).toEqual(['../types'])
    expect(importsIn("const C = ['effective_from', 'x']")).toEqual([])
  })

  it('sees the imports it is checking, read off a real file', () => {
    expect(importsIn(code('types.ts'))).toEqual(expect.arrayContaining(['react', 'lucide-react', '@/types/catalog']))
  })

  it('allows lucide-react and a relative path resolving inside the package, and rejects everything else, naming the offender', () => {
    const offending = [
      "import { useKpis } from '@/hooks/use-kpis'",
      "import { KpiCard } from '@/components/kpi/kpi-card'",
      "import React from 'react'",
    ].join('\n')
    expect(offendersIn('reports/index.ts', offending)).toEqual([
      '@/hooks/use-kpis',
      '@/components/kpi/kpi-card',
      'react',
    ])
    expect(
      offendersIn('reports/index.ts', "import { Bell } from 'lucide-react'\nimport type { X } from '../types'")
    ).toEqual([])
  })

  it('rejects a relative import that climbs out of its own package directory, even though it starts with ../', () => {
    expect(offendersIn('reports/index.ts', "import { useKpis } from '../../../hooks/use-kpis'")).toEqual([
      '../../../hooks/use-kpis',
    ])
    expect(offendersIn('reports/index.ts', "import { helper } from './helper'")).toEqual([])
    expect(offendersIn('reports/index.ts', "import { descriptor } from '../kpis'")).toEqual(['../kpis'])
  })

  it('fails any dynamic import() written with a template literal', () => {
    expect(offendersIn('reports/index.ts', 'const load = () => import(`../../../hooks/use-kpis`)')).toEqual([
      'import(`../../../hooks/use-kpis`)',
    ])
  })

  it('allows a deferred import of a specifier it refuses to import statically', () => {
    const specifier = '@/services/kpi/client'

    expect(offendersIn('kpis/index.ts', `const load = () => import('${specifier}')`)).toEqual([])
    expect(offendersIn('kpis/index.ts', `import { listKpis } from '${specifier}'`)).toEqual([specifier])
  })

  it('treats require() as static even though it is written as a call', () => {
    expect(offendersIn('kpis/index.ts', "const c = require('@/services/kpi/client')")).toEqual([
      '@/services/kpi/client',
    ])
  })

  it('fails a disallowed import even when it is written inside a comment', () => {
    expect(offendersIn('reports/index.ts', "// import { useKpis } from '@/hooks/use-kpis'")).toEqual([
      '@/hooks/use-kpis',
    ])
  })
})

describe('tracked feature packages', () => {
  it('tracks only the known feature packages in git, regardless of what an overlay adds to disk', (ctx) => {
    try {
      execFileSync('git', ['rev-parse', '--is-inside-work-tree'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      })
    } catch (err) {
      const stderr =
        err !== null && typeof err === 'object' && 'stderr' in err ? String((err as { stderr: unknown }).stderr) : ''
      if (stderr.includes('not a git repository')) {
        ctx.skip(
          'not a git work tree (an assembled overlay tree); this guard only applies to the repo itself'
        )
        return
      }
      throw err
    }

    const tracked = execFileSync('git', ['ls-files', '-s', 'src/features'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
    const trackedPackageDirs = new Set<string>()
    for (const line of tracked.split('\n')) {
      if (line === '') continue
      const tabIndex = line.indexOf('\t')
      const mode = line.slice(0, tabIndex).split(' ')[0]
      const parts = line.slice(tabIndex + 1).split('/')
      const isPackageEntry = parts.length > 3 || (parts.length === 3 && (mode === '120000' || mode === '160000'))
      if (isPackageEntry) trackedPackageDirs.add(parts[2])
    }
    expect([...trackedPackageDirs].sort()).toEqual([])
  })
})
