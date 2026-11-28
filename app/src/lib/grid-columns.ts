export function evenGridColumns(count: number): string {
  if (count <= 1) return ''
  if (count === 2 || count === 4) return 'md:grid-cols-2'
  return 'md:grid-cols-2 lg:grid-cols-3'
}
