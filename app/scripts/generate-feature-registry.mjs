#!/usr/bin/env node
import { readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderMockSlices, sliceContributions } from './generate-mock-slices.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const toStdout = args.includes('--stdout')
const slicesToStdout = args.includes('--stdout-slices')
const anyStdout = toStdout || slicesToStdout
const dirFlag = args.indexOf('--dir')
const DEFAULT_FEATURES_DIR = join(ROOT, 'src/features')
const FEATURES_DIR = dirFlag === -1 ? DEFAULT_FEATURES_DIR : resolve(args[dirFlag + 1])
const OUT = join(ROOT, 'src/features/generated-registry.ts')
const SLICES_OUT = join(ROOT, 'src/stores/generated-mock-slices.ts')

if (dirFlag !== -1 && !anyStdout) {
  console.error(
    '--dir requires --stdout: --dir exists only for tests, which read stdout and ' +
      'never need to overwrite the checked-in registry, and running it without ' +
      '--stdout would silently replace src/features/generated-registry.ts with ' +
      'whatever --dir points at.'
  )
  process.exit(1)
}

if (
  dirFlag !== -1 &&
  !slicesToStdout &&
  FEATURES_DIR !== DEFAULT_FEATURES_DIR &&
  !FEATURES_DIR.startsWith(DEFAULT_FEATURES_DIR + sep)
) {
  console.error(
    `--dir must point inside ${DEFAULT_FEATURES_DIR}, because the imports this ` +
      `script emits are relative to src/features/generated-registry.ts and would ` +
      `not resolve from anywhere else. Got: ${FEATURES_DIR}`
  )
  process.exit(1)
}

function containsTsFile(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (containsTsFile(path)) return true
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      return true
    }
  }
  return false
}

const UNSAFE_KEYS = new Set(['__proto__'])

function isSafeName(name) {
  return /^[A-Za-z0-9_.-]+$/.test(name) && !UNSAFE_KEYS.has(name)
}

function packages(dir) {
  if (!existsSync(dir)) return []
  const names = readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort()

  const found = []
  for (const name of names) {
    const pkgDir = join(dir, name)
    if (!existsSync(join(pkgDir, 'index.ts'))) {
      if (containsTsFile(pkgDir)) {
        throw new Error(
          `src/features/${name} looks like a feature package (it contains a .ts or .tsx file) ` +
            `but has no index.ts. Every package must export its descriptor from ` +
            `src/features/${name}/index.ts.`
        )
      }
      continue
    }
    if (UNSAFE_KEYS.has(name)) {
      throw new Error(
        `src/features/${name} cannot be a package directory name. It is a legal directory ` +
          `name and a legal object key, but not a DATA one: '${name}' in an object literal ` +
          `sets the prototype instead of an own property, so this feature would vanish from ` +
          `the registry with the build still green. Rename the directory.`
      )
    }
    if (!isSafeName(name)) {
      throw new Error(
        `src/features/${name} is not a valid package directory name: it must be usable both ` +
          `as an import path segment and as an object key without escaping. Rename the ` +
          `directory using only letters, digits, underscore, hyphen, and dot.`
      )
    }
    found.push(name)
  }

  const seenIdentifiers = new Map()
  for (const name of found) {
    const id = identifier(name)
    const priorName = seenIdentifiers.get(id)
    if (priorName) {
      throw new Error(
        `src/features/${priorName} and src/features/${name} both mangle to the identifier ` +
          `'${id}'. Rename one of the directories so their generated identifiers differ.`
      )
    }
    seenIdentifiers.set(id, name)
  }

  return found
}

function render(names) {
  const header = [
    "import type { FeatureDescriptor } from './types'",
    '',
  ]
  if (names.length === 0) {
    return [
      ...header,
      'export const FEATURES: Record<string, FeatureDescriptor> = {}',
      '',
    ].join('\n')
  }
  return [
    ...header,
    ...names.map((name) => `import { descriptor as ${identifier(name)} } from './${name}'`),
    '',
    'export const FEATURES: Record<string, FeatureDescriptor> = {',
    ...names.map((name) => `  '${name}': ${identifier(name)},`),
    '}',
    '',
  ].join('\n')
}

function identifier(name) {
  return `descriptor_${name.replace(/[^A-Za-z0-9_$]/g, '_')}`
}

try {
  const names = packages(FEATURES_DIR)
  const registry = render(names)
  const slices = renderMockSlices(sliceContributions(ROOT, FEATURES_DIR, names))
  if (slicesToStdout) process.stdout.write(slices)
  else if (toStdout) process.stdout.write(registry)
  else {
    writeFileSync(OUT, registry)
    writeFileSync(SLICES_OUT, slices)
  }
} catch (err) {
  console.error(`generate-feature-registry: ${err.message}`)
  process.exit(1)
}
