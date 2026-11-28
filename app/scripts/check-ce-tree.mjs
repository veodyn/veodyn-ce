#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ENTERPRISE_PATHS } from './enterprise-paths.mjs'

const APP_ROOT = process.env.CE_TREE_APP_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..')
const PATHS = process.env.CE_TREE_PATHS_JSON ? JSON.parse(process.env.CE_TREE_PATHS_JSON) : ENTERPRISE_PATHS

function main() {
  if (PATHS.length === 0) {
    console.error('check-ce-tree: the enterprise path list is empty, so this run would check nothing. Refusing.')
    return 2
  }

  const present = PATHS.filter((path) => existsSync(join(APP_ROOT, path)))

  if (present.length === 0) {
    console.log(`check-ce-tree: clean. None of the ${PATHS.length} enterprise paths is present in this tree.`)
    return 0
  }

  console.error(
    `check-ce-tree: ${present.length} enterprise path(s) are present in the community tree and must not be:`
  )
  for (const path of present) console.error(`  ${path}`)
  console.error(
    'check-ce-tree: these belong to the enterprise pack. Either the file was added here by mistake, or it is ' +
      'genuinely community code and its entry in scripts/enterprise-paths.mjs is wrong, in which case remove the ' +
      'entry and say in the commit message which consumers decided it.'
  )
  return 1
}

process.exitCode = main()
