'use client'

import { useAuthStore, type Permission } from '@/stores/auth-store'

interface RequirePermissionProps {
  permission: Permission | Permission[]
  requireAll?: boolean
  children: React.ReactNode
  fallback?: React.ReactNode
}

export function RequirePermission({
  permission,
  requireAll = false,
  children,
  fallback,
}: RequirePermissionProps) {
  const currentUser = useAuthStore((s) => s.currentUser)

  if (!currentUser) {
    return fallback ? <>{fallback}</> : null
  }

  const perms = Array.isArray(permission) ? permission : [permission]
  const hasAccess = requireAll
    ? perms.every((p) => currentUser.hasPermission(p))
    : perms.some((p) => currentUser.hasPermission(p))

  if (!hasAccess) {
    return fallback ? (
      <>{fallback}</>
    ) : (
      <div className="p-6 text-center text-muted-foreground">
        You don&apos;t have permission to access this page.
      </div>
    )
  }

  return <>{children}</>
}

export function RequireAdmin({
  children,
  fallback,
}: {
  children: React.ReactNode
  fallback?: React.ReactNode
}) {
  return (
    <RequirePermission permission="admin" fallback={fallback}>
      {children}
    </RequirePermission>
  )
}
