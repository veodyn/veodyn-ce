import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const PLUGINS_ROOT = join(process.cwd(), 'src/plugins')

const PACKAGES = readdirSync(PLUGINS_ROOT)
  .filter((name) => statSync(join(PLUGINS_ROOT, name)).isDirectory())
  .sort()

const SOURCE_EXTENSIONS = /\.(?:tsx|ts|jsx|js|mjs|cjs|mts|cts)$/

function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) return sourceFilesUnder(abs)
    if (!SOURCE_EXTENSIONS.test(name) || name.includes('.test.')) return []
    return [relative(PLUGINS_ROOT, abs)]
  })
}

const FILES = PACKAGES.flatMap((pkg) => sourceFilesUnder(join(PLUGINS_ROOT, pkg))).sort()

const ALLOWED = [
  'react',
  'lucide-react',
  '@veodyn/viz',
  '@/lib/mock-data',
  'react-map-gl/maplibre',
  'maplibre-gl/dist/maplibre-gl.css',
]

const ALLOWED_PREFIXES = ['@/components/ui/', '@veodyn/viz/ui', './', '../']

function stripComments(source: string): string {
  const lines: string[] = []
  let inBlock = false
  for (const line of source.split('\n')) {
    let rest = line
    let kept = ''
    while (rest !== '') {
      if (inBlock) {
        const end = rest.indexOf('*/')
        if (end === -1) break
        rest = rest.slice(end + 2)
        inBlock = false
        continue
      }
      const block = rest.indexOf('/*')
      const eol = rest.indexOf('//')
      if (block === -1 && eol === -1) {
        kept += rest
        break
      }
      if (eol !== -1 && (block === -1 || eol < block)) {
        kept += rest.slice(0, eol)
        break
      }
      kept += rest.slice(0, block)
      rest = rest.slice(block + 2)
      inBlock = true
    }
    lines.push(kept)
  }
  return lines.join('\n')
}

function code(file: string): string {
  return stripComments(readFileSync(join(PLUGINS_ROOT, file), 'utf8'))
}

function importsIn(source: string): string[] {
  return [...source.matchAll(/(?<![\w$.])(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
    (match) => match[1]
  )
}

function offendersIn(source: string): string[] {
  return importsIn(source).filter(
    (specifier) =>
      !ALLOWED.includes(specifier) && !ALLOWED_PREFIXES.some((p) => specifier.startsWith(p))
  )
}

describe('plugin import boundary', () => {
  it.each(FILES)('%s imports only from the plugin surface', (file) => {
    expect(offendersIn(code(file))).toEqual([])
  })

  it.each(FILES)('%s never names the app visualization components', (file) => {
    expect(code(file)).not.toContain('components/visualizations')
  })
})

describe('plugin import boundary, self-checks', () => {
  it('finds the packages on disk, so a new one is covered on arrival', () => {
    expect(PACKAGES).toContain('example')
    expect(PACKAGES.length).toBeGreaterThan(0)
  })

  it.each(PACKAGES)('%s contributes source files to the guard', (pkg) => {
    expect(FILES.filter((f) => f.startsWith(`${pkg}${sep}`)).length).toBeGreaterThan(0)
  })

  it('finds every plugin source file', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(2)
    expect(FILES).toEqual(
      expect.arrayContaining([join('example', 'hello-panel.ts'), join('example', 'index.ts')])
    )
  })

  it('reads an import as an import and an identifier as an identifier', () => {
    expect(importsIn("import { a } from '@veodyn/viz'")).toEqual(['@veodyn/viz'])
    expect(importsIn("import './side-effect'")).toEqual(['./side-effect'])
    expect(importsIn("const x = require('node:fs')")).toEqual(['node:fs'])
    expect(importsIn("const C = ['effective_from', 'x']")).toEqual([])
    expect(importsIn("const C = ['transform', 'valid_from']")).toEqual([])
  })

  it('sees the imports it is checking', () => {
    expect(importsIn(code(join('example', 'hello-panel.ts')))).toEqual(
      expect.arrayContaining(['lucide-react', '@veodyn/viz', '@/components/ui/card'])
    )
    expect(importsIn(code(join('example', 'index.ts')))).toEqual(
      expect.arrayContaining(['@veodyn/viz', './hello-panel'])
    )
  })

  it('catches a forbidden import in code, and ignores one written in a comment', () => {
    const offending = [
      "import { MapRenderer } from '@veodyn/viz/components/visualizations/map-renderer'",
      "import Image from 'next/image'",
      "const mod = await import('@/lib/env')",
    ].join('\n')
    expect(offendersIn(offending)).toEqual([
      '@veodyn/viz/components/visualizations/map-renderer',
      'next/image',
      '@/lib/env',
    ])
    expect(offendersIn(code(join('example', 'hello-panel.ts')))).toEqual([])
    expect(
      offendersIn(stripComments("// import x from '@veodyn/viz/components/visualizations/map-renderer'"))
    ).toEqual([])
  })
})
