#!/usr/bin/env node
import { readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const toStdout = args.includes('--stdout')
const dirFlag = args.indexOf('--dir')
const PLUGINS_DIR = dirFlag === -1 ? join(ROOT, 'src/plugins') : args[dirFlag + 1]
const OUT = join(ROOT, 'src/plugins/generated-registry.ts')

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

function isSafeName(name) {
  return /^[A-Za-z0-9_.-]+$/.test(name)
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
          `src/plugins/${name} looks like a plugin package (it contains a .ts or .tsx file) ` +
            `but has no index.ts. Every package must export its registration from ` +
            `src/plugins/${name}/index.ts.`
        )
      }
      continue
    }
    if (!isSafeName(name)) {
      throw new Error(
        `src/plugins/${name} is not a valid package directory name: it must be usable both ` +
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
        `src/plugins/${priorName} and src/plugins/${name} both mangle to the identifier ` +
          `'${id}'. Rename one of the directories so their generated identifiers differ.`
      )
    }
    seenIdentifiers.set(id, name)
  }

  return found
}

function render(names) {
  const header = [
  ]
  if (names.length === 0) {
    return [
      ...header,
      'export const PLUGIN_PACKAGES: Record<string, () => void> = {}',
      '',
    ].join('\n')
  }
  return [
    ...header,
    ...names.map((name) => `import { register as ${identifier(name)} } from './${name}'`),
    '',
    'export const PLUGIN_PACKAGES: Record<string, () => void> = {',
    ...names.map((name) => `  '${name}': ${identifier(name)},`),
    '}',
    '',
  ].join('\n')
}

function identifier(name) {
  return `register_${name.replace(/[^A-Za-z0-9_$]/g, '_')}`
}

try {
  const output = render(packages(PLUGINS_DIR))
  if (toStdout) process.stdout.write(output)
  else writeFileSync(OUT, output)
} catch (err) {
  console.error(`generate-plugin-registry: ${err.message}`)
  process.exit(1)
}
