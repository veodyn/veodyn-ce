const HEX_RE = /^#?[0-9a-fA-F]{6}$/
const HEX_SHORT_RE = /^#?[0-9a-fA-F]{3}$/

export function normalizeHex(value: string): string {
  const trimmed = value.trim()
  if (HEX_SHORT_RE.test(trimmed)) {
    const [r, g, b] = trimmed.replace(/^#/, '')
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  if (!HEX_RE.test(trimmed)) {
    throw new Error(`[chart-palette] not a #rgb or #rrggbb hex color: ${JSON.stringify(value)}`)
  }
  return `#${trimmed.replace(/^#/, '').toUpperCase()}`
}
