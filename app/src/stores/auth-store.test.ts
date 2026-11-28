import { beforeEach, describe, expect, it } from 'vitest'
import { buildPolicy } from '@/lib/policy'
import { useAuthStore } from '@/stores/auth-store'

describe('auth-store report publishing permission', () => {
  beforeEach(() => {
    useAuthStore.setState({
      currentUser: null,
      isAuthenticated: false,
      isLoading: true,
    })
  })

  it('lets the mock admin publish by being an admin, not by permission', async () => {
    await useAuthStore.getState().loadSession()

    const currentUser = useAuthStore.getState().currentUser
    expect(currentUser?.isAdmin).toBe(true)
    expect(currentUser?.hasPermission('publish_report')).toBe(false)
    expect(buildPolicy(currentUser ?? null).canPublishReport()).toBe(true)
  })
})
