import { validatePalette, formatReport, deriveDarkColumn, effectivePalette, CHART_PALETTE_SIZE } from '../packages/viz/src/lib/chart-palette.ts'
import {
  DEFAULT_PALETTE,
  DEFAULT_PALETTE_DARK,
  CHART_SURFACE_LIGHT,
  CHART_SURFACE_DARK,
} from '../src/lib/config-schema.ts'

const arg = process.argv[2]

let authored = null
if (arg !== undefined) {
  authored = arg
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (authored.length === 0) {
    console.error('No colors given. Pass a comma-separated list of hex colors, or no argument at all to check the shipped defaults.')
    process.exit(1)
  }
}

let failed = false
try {
  let runs
  if (authored === null) {
    runs = [
      { palette: DEFAULT_PALETTE, mode: 'light', surface: CHART_SURFACE_LIGHT, label: 'Light column (shipped default)' },
      { palette: DEFAULT_PALETTE_DARK, mode: 'dark', surface: CHART_SURFACE_DARK, label: 'Dark column (shipped default, hand-picked)' },
    ]
  } else {
    const light = effectivePalette(authored, CHART_PALETTE_SIZE)
    const dark = deriveDarkColumn(light)
    runs = [
      { palette: light, mode: 'light', surface: CHART_SURFACE_LIGHT, label: 'Light column (as given)' },
      { palette: dark, mode: 'dark', surface: CHART_SURFACE_DARK, label: 'Dark column (derived from the light column)' },
    ]
  }

  for (const run of runs) {
    const report = validatePalette(run.palette, { mode: run.mode, surface: run.surface })
    console.log(run.label)
    console.log(formatReport(report))
    console.log('')
    if (!report.ok) failed = true
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
}

if (failed) {
  console.log('One or more checks FAILED. A contrast WARN is not a failure, but it obligates visible labels or a table view.')
}
process.exit(failed ? 1 : 0)
