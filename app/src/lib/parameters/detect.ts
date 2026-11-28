import type { MockQueryParameter } from '@/lib/mock-data'

const TAG = /\{\{([^{}]*?)\}\}/g

const NOT_A_PARAMETER = ['/', '!', '>', '=', '^']

export function detectParameterNames(sql: string): string[] {
  const names: string[] = []

  for (const match of sql.matchAll(TAG)) {
    let key = match[1].trim()
    if (!key) continue
    if (NOT_A_PARAMETER.includes(key[0])) continue
    if (key[0] === '&' || key[0] === '#') key = key.slice(1).trim()
    const name = key.split('.')[0].trim()
    if (!name || names.includes(name)) continue
    names.push(name)
  }

  return names
}

export function syncParameters(
  existing: MockQueryParameter[],
  names: string[]
): MockQueryParameter[] {
  const kept = existing.filter((p) => names.includes(p.name))
  const added = names
    .filter((name) => !existing.some((p) => p.name === name))
    .map<MockQueryParameter>((name) => ({ name, title: name, type: 'text', value: null }))

  return [...kept, ...added]
}
