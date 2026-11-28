import type { CurrentUser } from '@/stores/auth-store'

export function mockOwner(user: CurrentUser | null): { id: number; name: string; email: string } {
  if (!user) {
    return { id: 1, name: 'Admin User', email: 'admin@example.com' }
  }
  return { id: user.id, name: user.name, email: user.email }
}
