import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export const FEATURES_ROOT = join(process.cwd(), 'src/features')
export const TYPES_MODULE = resolve(FEATURES_ROOT, 'types')

export const PACKAGES = readdirSync(FEATURES_ROOT)
  .filter((name) => statSync(join(FEATURES_ROOT, name)).isDirectory())
  .sort()

const SOURCE_EXTENSIONS = /\.(?:tsx|ts|jsx|js|mjs|cjs|mts|cts)$/

function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) return sourceFilesUnder(abs)
    if (!SOURCE_EXTENSIONS.test(name) || name.includes('.test.')) return []
    return [relative(FEATURES_ROOT, abs)]
  })
}

export const FILES = PACKAGES.flatMap((pkg) => sourceFilesUnder(join(FEATURES_ROOT, pkg))).sort()

export const ALLOWED = ['lucide-react']
export const ALLOWED_PREFIXES = ['./', '../']

export function code(file: string): string {
  return readFileSync(join(FEATURES_ROOT, file), 'utf8')
}

const SPECIFIER = /(?<![\w$.])(from|import|require)\s*(\()?\s*['"]([^'"]+)['"]/g

function specifiers(source: string): { keyword: string; deferred: boolean; specifier: string }[] {
  return [...source.matchAll(SPECIFIER)].map((match) => ({
    keyword: match[1],
    deferred: match[1] === 'import' && match[2] !== undefined,
    specifier: match[3],
  }))
}

export function importsIn(source: string): string[] {
  return specifiers(source)
    .filter((entry) => !entry.deferred)
    .map((entry) => entry.specifier)
}

export function deferredImportsIn(source: string): string[] {
  return specifiers(source)
    .filter((entry) => entry.deferred)
    .map((entry) => entry.specifier)
}

export function templateLiteralImportsIn(source: string): string[] {
  return [...source.matchAll(/(?<![\w$.])import\s*\(\s*`([^`]*)`/g)].map((match) => `import(\`${match[1]}\`)`)
}

function resolveRelative(file: string, specifier: string): string {
  return resolve(dirname(join(FEATURES_ROOT, file)), specifier)
}

function isOffender(file: string, specifier: string): boolean {
  if (ALLOWED.includes(specifier)) return false
  if (!ALLOWED_PREFIXES.some((prefix) => specifier.startsWith(prefix))) return true
  const resolved = resolveRelative(file, specifier)
  if (resolved === TYPES_MODULE) return false
  const pkgDir = resolve(FEATURES_ROOT, file.split(sep)[0])
  const rel = relative(pkgDir, resolved)
  return rel === '' ? false : rel.startsWith('..') || isAbsolute(rel)
}

export function offendersIn(file: string, source: string): string[] {
  return [
    ...importsIn(source).filter((specifier) => isOffender(file, specifier)),
    ...templateLiteralImportsIn(source),
  ]
}
