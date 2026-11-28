import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const SPECIFIER = /^@\/stores\/[A-Za-z0-9_.-]+$/

function identifier(name) {
  return name.replace(/[^A-Za-z0-9_$]/g, '_')
}

export function declaredSlices(pkg, source) {
  const matches = [...source.matchAll(/\bmockSlices\s*:\s*\[([^\]]*)\]/g)]
  if (matches.length === 0) {
    if (/\bmockSlices\b/.test(source)) {
      throw new Error(
        `src/features/${pkg}/index.ts writes 'mockSlices' but not as a literal array of ` +
          `single-quoted module specifiers. This generator reads the descriptor's SOURCE, so ` +
          `an array built from a constant or a spread cannot be resolved, and emitting nothing ` +
          `for it would ship a mock store missing that feature's actions with nothing red.`
      )
    }
    return []
  }
  if (matches.length > 1) {
    throw new Error(
      `src/features/${pkg}/index.ts declares mockSlices ${matches.length} times. One descriptor ` +
        `contributes one list, and which of them wins would otherwise be decided by this regex.`
    )
  }

  const inner = matches[0][1]
  const parts = inner
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
  const specifiers = []
  for (const part of parts) {
    const quoted = /^'([^']*)'$/.exec(part)
    if (quoted === null) {
      throw new Error(
        `src/features/${pkg}/index.ts has ${JSON.stringify(part)} in its mockSlices array. ` +
          `Every entry must be a single-quoted module specifier written out in full.`
      )
    }
    specifiers.push(quoted[1])
  }
  return specifiers
}

export function sliceContributions(appRoot, featuresDir, names) {
  const found = []
  const seen = new Map()
  for (const pkg of names) {
    const source = readFileSync(join(featuresDir, pkg, 'index.ts'), 'utf8')
    const specifiers = declaredSlices(pkg, source)
    for (let index = 0; index < specifiers.length; index += 1) {
      const specifier = specifiers[index]
      if (!SPECIFIER.test(specifier)) {
        throw new Error(
          `src/features/${pkg}/index.ts declares the mock slice '${specifier}', which is not of ` +
            `the form '@/stores/<module>'. A contributed slice stays in src/stores/: the feature ` +
            `boundary guard scans every file under a package directory, so a slice living in one ` +
            `would fail it as soon as it imported its feature's types.`
        )
      }
      const modulePath = join(appRoot, 'src', specifier.slice('@/'.length) + '.ts')
      if (!existsSync(modulePath)) {
        throw new Error(
          `src/features/${pkg}/index.ts declares the mock slice '${specifier}', but ` +
            `${modulePath} does not exist. A specifier is a string here and nothing else would ` +
            `resolve it until the generated file failed to compile, a long way from the typo.`
        )
      }
      const priorPkg = seen.get(specifier)
      if (priorPkg !== undefined) {
        throw new Error(
          `src/features/${priorPkg}/index.ts and src/features/${pkg}/index.ts both declare the ` +
            `mock slice '${specifier}'. Composing it twice would run its initialiser twice and ` +
            `emit a duplicate import binding. One slice belongs to one feature.`
        )
      }
      seen.set(specifier, pkg)
      found.push({ pkg, index, specifier })
    }
  }
  return found
}

const HEADER = [
  "import type { StateCreator } from 'zustand'",
  "import type { MockDataState } from './mock-data-store'",
]

export function renderMockSlices(contributions) {
  if (contributions.length === 0) {
    return [
      ...HEADER,
      '',
      'export type ContributedSlices = Record<never, never>',
      '',
      'export const createContributedSlices: StateCreator<MockDataState, [], [], ContributedSlices> = () => ({})',
      '',
    ].join('\n')
  }

  const named = contributions.map((entry) => ({
    ...entry,
    create: `createSlice_${identifier(entry.pkg)}_${entry.index}`,
    state: `SliceState_${identifier(entry.pkg)}_${entry.index}`,
  }))

  return [
    ...HEADER,
    ...named.map(
      (entry) =>
        `import ${entry.create}, { type ContributedSliceState as ${entry.state} } from '${entry.specifier}'`
    ),
    '',
    `export type ContributedSlices = ${named.map((entry) => entry.state).join(' & ')}`,
    '',
    'export const createContributedSlices: StateCreator<MockDataState, [], [], ContributedSlices> = (',
    '  set,',
    '  get,',
    '  store',
    ') => ({',
    ...named.map((entry) => `  ...${entry.create}(set, get, store),`),
    '})',
    '',
  ].join('\n')
}
