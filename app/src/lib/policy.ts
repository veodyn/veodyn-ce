import { useAuthStore, type CurrentUser } from '@/stores/auth-store'

export function usePolicy() {
  const currentUser = useAuthStore((s) => s.currentUser)
  return buildPolicy(currentUser)
}

export function buildPolicy(currentUser: CurrentUser | null) {
  if (!currentUser) {
    return {
      canCreateDataSource: () => false,
      canCreateDashboard: () => false,
      canCreateQuery: () => false,
      canCreateAlert: () => false,
      canCreateUser: () => false,
      canViewQuery: () => false,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      canEditQuery: (_obj?: { user?: { id: number } }) => false,
      canRun: () => false,
      canListUsers: () => false,
      canListDataSources: () => false,
      canViewAdminStatus: () => false,
      canPublishReport: () => false,
      canPublishDashboard: () => false,
      canPublishVisualization: () => false,
      canExportData: () => false,
      isAdmin: false,
    }
  }

  return {
    canCreateDataSource: () => currentUser.isAdmin,

    canCreateDashboard: () => currentUser.hasPermission('create_dashboard'),

    canCreateQuery: () => currentUser.hasPermission('create_query'),

    canCreateAlert: () => true,

    canCreateUser: () => currentUser.isAdmin,

    canViewQuery: () => currentUser.hasPermission('view_query'),

    canEditQuery: (obj?: { user?: { id: number } }) => {
      if (!obj) return currentUser.hasPermission('edit_query')
      return currentUser.canEdit(obj)
    },

    canRun: () => true,

    canListUsers: () =>
      currentUser.hasPermission('list_users') || currentUser.isAdmin,

    canListDataSources: () => currentUser.hasPermission('list_data_sources'),

    canViewAdminStatus: () => currentUser.hasPermission('super_admin'),

    canPublishReport: () => currentUser.isAdmin || currentUser.hasPermission('publish_report'),

    canPublishDashboard: () =>
      currentUser.isAdmin || currentUser.hasPermission('publish_dashboard'),
    canPublishVisualization: () =>
      currentUser.isAdmin || currentUser.hasPermission('publish_visualization'),

    canExportData: () => !currentUser.hasPermission('no_export_data'),

    isAdmin: currentUser.isAdmin,
  }
}
