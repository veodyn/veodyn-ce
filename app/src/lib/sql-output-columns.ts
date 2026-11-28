const AS_ALIAS = /\s+AS\s+("[^"]+"|`[^`]+`|[A-Za-z_][\w$]*)\s*$/i
const BARE_COLUMN = /^[A-Za-z_][\w$]*(\.[A-Za-z_][\w$]*)*$/

function unquote(name: string): string {
  const first = name[0]
  if ((first === '"' && name.endsWith('"')) || (first === '`' && name.endsWith('`'))) {
    return name.slice(1, -1)
  }
  return name
}

function blankLiterals(sql: string): string {
  let out = ''
  let i = 0
  while (i < sql.length) {
    const two = sql.slice(i, i + 2)
    if (two === '--') {
      const end = sql.indexOf('\n', i)
      const stop = end === -1 ? sql.length : end
      out += ' '.repeat(stop - i)
      i = stop
      continue
    }
    if (two === '/*') {
      const end = sql.indexOf('*/', i + 2)
      const stop = end === -1 ? sql.length : end + 2
      out += ' '.repeat(stop - i)
      i = stop
      continue
    }
    const char = sql[i]
    if (char === "'" || char === '"' || char === '`') {
      let j = i + 1
      while (j < sql.length && sql[j] !== char) {
        if (sql[j] === '\\') j += 1
        else if (sql[j] === char && sql[j + 1] === char) j += 1
        j += 1
      }
      const stop = Math.min(j + 1, sql.length)
      out += char === "'" ? ' '.repeat(stop - i) : sql.slice(i, stop)
      i = stop
      continue
    }
    out += char
    i += 1
  }
  return out
}

function topLevelParts(list: string, scanned: string): string[] | null {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < scanned.length; i += 1) {
    const char = scanned[i]
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i))
      start = i + 1
    }
    if (depth < 0) return null
  }
  if (depth !== 0) return null
  parts.push(list.slice(start))
  return parts
}

export function sqlOutputColumns(sql: string): string[] | null {
  const scanned = blankLiterals(sql)
  const upper = scanned.toUpperCase()

  if (/(^|[^\w$])WITH([^\w$]|$)/.test(upper)) return null
  if (/(^|[^\w$])UNION|INTERSECT|EXCEPT([^\w$]|$)/.test(upper)) return null

  const select = upper.search(/(^|[^\w$])SELECT([^\w$]|$)/)
  if (select === -1) return null
  const listStart = upper.indexOf('SELECT', select) + 'SELECT'.length

  let depth = 0
  let listEnd = -1
  for (let i = listStart; i < scanned.length; i += 1) {
    const char = scanned[i]
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (depth === 0 && upper.startsWith('FROM', i) && !/[\w$]/.test(upper[i - 1] ?? ' ')) {
      const after = upper[i + 4] ?? ' '
      if (!/[\w$]/.test(after)) {
        listEnd = i
        break
      }
    }
  }
  const stop = listEnd === -1 ? scanned.length : listEnd
  const list = sql.slice(listStart, stop)
  const parts = topLevelParts(list, scanned.slice(listStart, stop))
  if (parts == null) return null

  const names: string[] = []
  for (const raw of parts) {
    const item = raw.trim().replace(/;$/, '').trim()
    if (item === '') return null
    if (item.includes('*')) return null
    const aliased = AS_ALIAS.exec(item)
    if (aliased) {
      names.push(unquote(aliased[1]))
      continue
    }
    if (BARE_COLUMN.test(item)) {
      names.push(item.split('.').at(-1) ?? item)
      continue
    }
    if (/^"[^"]+"$/.test(item) || /^`[^`]+`$/.test(item)) {
      names.push(unquote(item))
      continue
    }
    return null
  }
  return names.length > 0 ? names : null
}

export function reconcileValueColumn(
  named: string,
  columns: string[] | null
): { column: string; corrected: boolean } {
  const wanted = named.trim()
  if (columns == null || columns.length === 0) return { column: wanted, corrected: false }
  if (columns.includes(wanted)) return { column: wanted, corrected: false }
  if (columns.length === 1) return { column: columns[0], corrected: true }
  return { column: wanted, corrected: false }
}
