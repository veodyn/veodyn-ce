import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const REDASH_ERA_PATTERNS: { name: string; re: RegExp }[] = [
  { name: 'gray color class', re: /\b(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:gray|slate|zinc|neutral|stone)-\d{2,3}\b/ },
  { name: 'hardcoded semantic color class', re: /\b(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/ },
  { name: 'arbitrary hex color', re: /\b(?:bg|text|border|ring|fill|stroke|from|via|to)-\[#[0-9a-fA-F]{3,8}\]/ },
  { name: 'rgb/hsl color literal', re: /\b(?:bg|text|border|ring|fill|stroke)-\[(?:rgb|hsl)a?\(/ },
  { name: 'hand-rolled input ring', re: /focus:ring-[12] focus:ring-ring/ },
  { name: 'hand-rolled underline tab strip', re: /border-b-2 -mb-px/ },
  { name: 'hand-rolled primary button', re: /rounded-md bg-primary text-primary-foreground/ },
  { name: 'raw <select> element', re: /<select[\s>]/ },
  { name: 'em or en dash', re: new RegExp('[\\u2014\\u2013]') },
  { name: 'dashed grid', re: /<CartesianGrid[^>]*strokeDasharray/ },
  { name: 'bare legend', re: /<Legend(?![^>]*\bcontent\s*=)[^>]*\/?>/ },
  { name: 'raw font size', re: /fontSize:\s*\d|fontSize\s*=\s*\{\s*\d|fontSize\s*=\s*["']\d/ },
  { name: 'yAxisId prop', re: /\byAxisId\s*=/ },
  { name: 'right-oriented axis', re: /orientation\s*=\s*["'{]?\s*["']?right/ },
]

export function findRedashEraChrome(source: string): string[] {
  return REDASH_ERA_PATTERNS.filter((p) => p.re.test(source)).map((p) => p.name)
}

export const SOURCE_ROOTS = [join(process.cwd(), 'src'), join(process.cwd(), 'packages', 'viz', 'src')]

export function readAppSource(relFromSrc: string): string {
  const root = SOURCE_ROOTS.find((candidate) => existsSync(join(candidate, relFromSrc)))
  return readFileSync(join(root ?? SOURCE_ROOTS[0], relFromSrc), 'utf8')
}
