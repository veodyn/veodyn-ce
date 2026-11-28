export type LibraryKind = 'query' | 'dashboard' | 'kpi' | 'report' | 'snippet' | 'message'

export type RemovalSemantic = 'archive' | 'delete'

interface RemovalDescriptor {
  semantic: RemovalSemantic
  noun: string
  consequence: string
}

const REMOVAL: Record<LibraryKind, RemovalDescriptor> = {
  query: {
    semantic: 'archive',
    noun: 'query',
    consequence:
      'Its alerts, its refresh schedule and any dashboard widgets built on it will be removed, and those do not come back. The query itself can be restored from the Archive tab.',
  },
  dashboard: {
    semantic: 'archive',
    noun: 'dashboard',
    consequence:
      'It leaves your dashboards and any public link to it stops working. You can restore it from the Archive tab.',
  },
  kpi: {
    semantic: 'delete',
    noun: 'KPI',
    consequence:
      'This removes the KPI along with its target, thresholds and history. The query it reads is not removed and stays in your queries. It cannot be undone.',
  },
  report: {
    semantic: 'delete',
    noun: 'report',
    consequence:
      'This removes the report and every block in it, for everyone. Any public link to it stops working. It cannot be undone.',
  },
  message: {
    semantic: 'delete',
    noun: 'message',
    consequence:
      'This removes the message, its wording in every language and its delivery record, for everyone. If it is on the air, riders stop seeing it once the alert feed next rebuilds. It cannot be undone.',
  },
  snippet: {
    semantic: 'delete',
    noun: 'snippet',
    consequence: 'This removes the snippet for everyone in the organization. It cannot be undone.',
  },
}

export interface RemovalCopy {
  verb: string
  title: string
  description: string
}

export function removalCopy(kind: LibraryKind, name: string | null | undefined): RemovalCopy {
  const descriptor = REMOVAL[kind]
  const verb = descriptor.semantic === 'archive' ? 'Archive' : 'Delete'
  return {
    verb,
    title: name ? `${verb} "${name}"?` : `${verb} ${descriptor.noun}?`,
    description: descriptor.consequence,
  }
}

export function isRecoverable(kind: LibraryKind): boolean {
  return REMOVAL[kind].semantic === 'archive'
}
