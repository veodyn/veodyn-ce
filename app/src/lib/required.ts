export function required<T>(value: T | null | undefined, what: string): T {
  if (value == null) throw new Error(`${what} was expected to be present, and was not`)
  return value
}
