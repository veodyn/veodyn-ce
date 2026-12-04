import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'

const APP_ROOT = process.cwd()
const PACKAGE_SOURCE_ROOTS = readdirSync(join(APP_ROOT, 'packages'))
  .map((pkg) => join('packages', pkg, 'src'))
  .filter((root) => existsSync(join(APP_ROOT, root)) && statSync(join(APP_ROOT, root)).isDirectory())
const SCANNED_ROOTS = ['src', ...PACKAGE_SOURCE_ROOTS]
const SOURCE_FILE = /\.(?:ts|tsx|mts)$/
const NOT_RUNTIME_SOURCE = /\.(?:test|spec)\.|\.d\.ts$/

function sourceFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) return name === 'generated' ? [] : sourceFilesUnder(abs)
    return SOURCE_FILE.test(name) && !NOT_RUNTIME_SOURCE.test(name) ? [abs] : []
  })
}

function hasOnlyTypeBindings(clause: ts.ImportClause): boolean {
  if (clause.isTypeOnly) return true
  if (clause.name) return false
  const bindings = clause.namedBindings
  if (!bindings || !ts.isNamedImports(bindings)) return false
  return bindings.elements.length > 0 && bindings.elements.every((element) => element.isTypeOnly)
}

function isTypeOnlyExport(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true
  const clause = node.exportClause
  return !!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((e) => e.isTypeOnly)
}

export function runtimeSpecifiers(fileName: string, source: string): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false)
  return file.statements.flatMap((statement) => {
    if (ts.isImportDeclaration(statement)) {
      if (statement.importClause && hasOnlyTypeBindings(statement.importClause)) return []
      return [(statement.moduleSpecifier as ts.StringLiteral).text]
    }
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) {
      return isTypeOnlyExport(statement) ? [] : [(statement.moduleSpecifier as ts.StringLiteral).text]
    }
    return []
  })
}

function compilerOptions(): ts.CompilerOptions {
  const configPath = join(APP_ROOT, 'tsconfig.json')
  const config = ts.readConfigFile(configPath, ts.sys.readFile)
  return ts.parseJsonConfigFileContent(config.config, ts.sys, APP_ROOT).options
}

export type ImportGraph = Map<string, string[]>

export function buildImportGraph(): ImportGraph {
  const options = compilerOptions()
  const files = SCANNED_ROOTS.flatMap((root) => sourceFilesUnder(join(APP_ROOT, root)))
  const known = new Set(files)
  const graph: ImportGraph = new Map()
  for (const file of files) {
    const targets = runtimeSpecifiers(file, readFileSync(file, 'utf8'))
      .map((specifier) => ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName)
      .filter((target): target is string => !!target && known.has(target))
    graph.set(relative(APP_ROOT, file).split(sep).join('/'), [
      ...new Set(targets.map((target) => relative(APP_ROOT, target).split(sep).join('/'))),
    ])
  }
  return graph
}

export function stronglyConnected(graph: ImportGraph): string[][] {
  let counter = 0
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const stack: string[] = []
  const onStack = new Set<string>()
  const components: string[][] = []

  const lowOf = (node: string) => low.get(node) ?? Infinity
  const indexOf = (node: string) => index.get(node) ?? Infinity

  const visit = (node: string) => {
    index.set(node, counter)
    low.set(node, counter)
    counter += 1
    stack.push(node)
    onStack.add(node)
    for (const next of graph.get(node) ?? []) {
      if (!index.has(next)) {
        visit(next)
        low.set(node, Math.min(lowOf(node), lowOf(next)))
      } else if (onStack.has(next)) {
        low.set(node, Math.min(lowOf(node), indexOf(next)))
      }
    }
    if (lowOf(node) !== indexOf(node)) return
    const component: string[] = []
    let member: string | undefined
    do {
      member = stack.pop()
      if (member === undefined) break
      onStack.delete(member)
      component.push(member)
    } while (member !== node)
    const selfLoop = component.length === 1 && (graph.get(node) ?? []).includes(node)
    if (component.length > 1 || selfLoop) components.push(component.sort())
  }

  for (const node of [...graph.keys()].sort()) if (!index.has(node)) visit(node)
  return components.sort((a, b) => a[0].localeCompare(b[0]))
}
