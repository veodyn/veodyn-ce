const JOINS_DIRECTLY = new Set(['.', '('])

export function isWholeJsonQuery(token: string): boolean {
  const text = token.trim()
  if (!text.startsWith('{')) return false
  try {
    return typeof JSON.parse(text) === 'object'
  } catch {
    return false
  }
}

export function appendSqlToken(buffer: string, token: string): string {
  if (token === '') return buffer
  if (isWholeJsonQuery(token)) return token
  if (buffer === '') return token
  const last = buffer[buffer.length - 1]
  if (/\s/.test(last)) return buffer + token
  if (JOINS_DIRECTLY.has(last)) return buffer + token
  return `${buffer} ${token}`
}
