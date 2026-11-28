import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { ENTERPRISE_PATHS } from '../../scripts/enterprise-paths.mjs'

export const SRC_ROOT = join(process.cwd(), 'src')
const PACKAGE_SRC_ROOTS = [join(process.cwd(), 'packages', 'viz', 'src')]

const ENTERPRISE_TREE_PATHS: string[] = (ENTERPRISE_PATHS as string[]).map((path) => path.split('/').join(sep))

export function routePrefixes(paths: string[] = ENTERPRISE_PATHS as string[]): string[] {
  return paths
    .filter((path) => path.startsWith('src/app/') && !/\.[a-z]+$/.test(path))
    .map((path) => path.slice('src/app'.length))
    .sort()
}

export const PREFIXES = routePrefixes()

export interface RouteLink {
  file: string
  line: number
  literal: string
}

type Scan = { line: number; text: string }

export function literalsIn(source: string): Scan[] {
  const found: Scan[] = []
  let line = 1
  let i = 0

  while (i < source.length) {
    const char = source[i]
    const next = source[i + 1]

    if (char === '\n') {
      line += 1
      i += 1
      continue
    }
    if (char === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1
      continue
    }
    if (char === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line += 1
        i += 1
      }
      i += 2
      continue
    }
    if (char === "'" || char === '"' || char === '`') {
      const opened = line
      const closer = char
      let text = ''
      i += 1
      while (i < source.length && source[i] !== closer) {
        if (source[i] === '\\') {
          text += source[i + 1] ?? ''
          i += 2
          continue
        }
        if (source[i] === '\n') {
          if (closer !== '`') break
          line += 1
        }
        text += source[i]
        i += 1
      }
      i += 1
      found.push({ line: opened, text })
      continue
    }
    i += 1
  }

  return found
}

function addressesPrefix(text: string, prefix: string): boolean {
  if (!text.startsWith(prefix)) return false
  const rest = text.slice(prefix.length)
  return rest === '' || rest.startsWith('/') || rest.startsWith('?') || rest.startsWith('#')
}

export function routeLinksIn(file: string, source: string, prefixes: string[] = PREFIXES): RouteLink[] {
  return literalsIn(source)
    .filter((scan) => prefixes.some((prefix) => addressesPrefix(scan.text, prefix)))
    .map((scan) => ({ file, line: scan.line, literal: scan.text }))
}

const SOURCE_EXTENSIONS = /\.tsx?$/

export function isSkipped(rel: string): boolean {
  if (ENTERPRISE_TREE_PATHS.some((path) => rel === path || rel.startsWith(`${path}${sep}`))) return true
  if (rel.includes('.test.') || rel.startsWith(`src${sep}test${sep}`)) return true
  if (rel.endsWith('-test-harness.ts') || rel.endsWith('.test-helpers.tsx')) return true
  return false
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) return walk(abs)
    if (!SOURCE_EXTENSIONS.test(name)) return []
    const rel = relative(process.cwd(), abs)
    return isSkipped(rel) ? [] : [rel]
  })
}

export const FILES = [SRC_ROOT, ...PACKAGE_SRC_ROOTS.filter((root) => existsSync(root))].flatMap(walk).sort()

export function code(file: string): string {
  return readFileSync(join(process.cwd(), file), 'utf8')
}

export function scanTree(files: string[] = FILES): RouteLink[] {
  return files.flatMap((file) => routeLinksIn(file, code(file)))
}
