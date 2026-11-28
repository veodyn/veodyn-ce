import type { MockUser } from '@/lib/mock-data'

export type Permission =
  | 'admin'
  | 'super_admin'
  | 'list_users'
  | 'create_query'
  | 'edit_query'
  | 'view_query'
  | 'view_source'
  | 'execute_query'
  | 'list_dashboards'
  | 'create_dashboard'
  | 'edit_dashboard'
  | 'list_alerts'
  | 'list_data_sources'
  | 'schedule_query'
  | 'publish_report'
  | 'publish_dashboard'
  | 'publish_visualization'
  | 'no_export_data'

export interface CurrentUser extends MockUser {
  permissions: Permission[]
  isAdmin: boolean
  hasPermission: (permission: Permission) => boolean
  canEdit: (object: { user_id?: number; user?: { id: number } }) => boolean
  canCreate: () => boolean
}

export interface ClientConfig {
  allowScriptsInUserInput: boolean
  showPermissionsControl: boolean
  allowCustomJSVisualizations: boolean
  autoPublishNamedQueries: boolean
  disablePublicUrls: boolean
  dateFormat: string
  dateTimeFormat: string
  floatFormat: string
  integerFormat: string
  mailSettingsMissing: boolean
  dashboardRefreshIntervals: number[]
  queryRefreshIntervals: number[]
  pageSize: number
  pageSizeOptions: number[]
}

export interface SessionPayload {
  user: Record<string, unknown>
  client_config: Partial<ClientConfig>
  messages: string[]
  org_name?: string
  org_slug?: string
}

export type InitialSession =
  | { status: 'authenticated'; payload: SessionPayload; needsApiKeyHeal: boolean }
  | { status: 'anonymous' }
  | null

export function buildCurrentUser(raw: Record<string, unknown>): CurrentUser {
  const permissions = (raw.permissions as Permission[]) || []
  const isAdmin = permissions.includes('admin')
  const user: CurrentUser = {
    id: raw.id as number,
    name: raw.name as string,
    email: raw.email as string,
    profile_image_url: (raw.profile_image_url as string) || '',
    groups: (raw.groups as number[]) || [],
    api_key: (raw.api_key as string) || '',
    created_at: (raw.created_at as string) || '',
    updated_at: (raw.updated_at as string) || '',
    is_disabled: (raw.is_disabled as boolean) || false,
    is_invitation_pending: (raw.is_invitation_pending as boolean) || false,
    active_at: (raw.active_at as string) || '',
    is_email_verified: (raw.is_email_verified as boolean) || true,
    auth_type: (raw.auth_type as string) || 'password',
    permissions,
    isAdmin,
    hasPermission: (permission: Permission) => permissions.includes(permission),
    canEdit: (object) => {
      if (isAdmin) return true
      const ownerId = object.user_id ?? object.user?.id
      return ownerId === (raw.id as number)
    },
    canCreate: () =>
      permissions.includes('create_query') ||
      permissions.includes('create_dashboard') ||
      permissions.includes('list_alerts'),
  }
  return user
}

const ADMIN_PERMISSIONS: Permission[] = [
  'admin', 'super_admin', 'list_users', 'create_query', 'edit_query',
  'view_query', 'view_source', 'execute_query', 'list_dashboards',
  'create_dashboard', 'edit_dashboard', 'list_alerts', 'list_data_sources',
  'schedule_query',
]
const DEFAULT_PERMISSIONS: Permission[] = [
  'create_query', 'edit_query', 'view_query', 'view_source',
  'execute_query', 'list_dashboards', 'create_dashboard', 'edit_dashboard',
  'list_alerts', 'list_data_sources', 'schedule_query',
]
const READONLY_PERMISSIONS: Permission[] = [
  'view_query', 'list_dashboards', 'list_alerts',
]

function getPermissionsForGroups(groupIds: number[]): Permission[] {
  const perms = new Set<Permission>()
  for (const gid of groupIds) {
    const set = gid === 1 ? ADMIN_PERMISSIONS : gid === 2 ? DEFAULT_PERMISSIONS : READONLY_PERMISSIONS
    for (const p of set) perms.add(p)
  }
  return Array.from(perms)
}

export function buildMockCurrentUser(user: MockUser): CurrentUser {
  const permissions = getPermissionsForGroups(user.groups)
  return buildCurrentUser({ ...user, permissions })
}

export const defaultClientConfig: ClientConfig = {
  allowScriptsInUserInput: false,
  showPermissionsControl: true,
  allowCustomJSVisualizations: false,
  autoPublishNamedQueries: true,
  disablePublicUrls: false,
  dateFormat: 'MM/DD/YY',
  dateTimeFormat: 'MM/DD/YY HH:mm',
  floatFormat: '0,0.00',
  integerFormat: '0,0',
  mailSettingsMissing: false,
  dashboardRefreshIntervals: [60, 300, 600, 1800, 3600, 43200, 86400],
  queryRefreshIntervals: [60, 300, 600, 900, 1800, 3600, 7200, 10800, 14400, 18000, 21600, 43200, 86400, 604800],
  pageSize: 25,
  pageSizeOptions: [5, 10, 20, 25, 50, 100, 250],
}

const MOCK_SESSION_COOKIE = 'session=mock-demo-session'

export function setMockSession(present: boolean) {
  if (typeof document === 'undefined') return
  document.cookie = present
    ? `${MOCK_SESSION_COOKIE}; path=/; SameSite=Lax`
    : 'session=; path=/; Max-Age=0; SameSite=Lax'
}

const SIGNED_OUT_KEY = 'veodyn.signed-out'

export function readSignedOut(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SIGNED_OUT_KEY) === '1'
  } catch {
    return false
  }
}

export function writeSignedOut(signedOut: boolean) {
  if (typeof window === 'undefined') return
  try {
    if (signedOut) window.localStorage.setItem(SIGNED_OUT_KEY, '1')
    else window.localStorage.removeItem(SIGNED_OUT_KEY)
  } catch {
  }
}
