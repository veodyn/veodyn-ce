import { create } from 'zustand'
import { currentUser as mockCurrentUser, mockUsers } from '@/lib/mock-data'
import { USE_REAL_API } from '@/services/redash/config'
import {
  buildCurrentUser,
  buildMockCurrentUser,
  defaultClientConfig,
  readSignedOut,
  setMockSession,
  writeSignedOut,
  type ClientConfig,
  type CurrentUser,
  type InitialSession,
} from '@/stores/auth-identity'
import { signInThrough } from '@/stores/auth-sign-in'
import type { DemoPersona } from '@/lib/config-schema'

export type {
  ClientConfig,
  CurrentUser,
  InitialSession,
  Permission,
} from '@/stores/auth-identity'

interface AuthState {
  currentUser: CurrentUser | null
  isAuthenticated: boolean
  isLoading: boolean
  clientConfig: ClientConfig
  orgName: string | null
  orgSlug: string | null
  messages: string[]
  useRealApi: boolean
  loginError: string | null

  loadSession: () => Promise<void>
  requireSession: () => Promise<boolean>
  login: (email: string, password?: string) => Promise<boolean>
  loginAsDemo: (persona: DemoPersona) => Promise<boolean>
  logout: () => Promise<boolean>
  setApiKey: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  currentUser: null,
  isAuthenticated: false,
  isLoading: true,
  clientConfig: defaultClientConfig,
  orgName: null,
  orgSlug: null,
  messages: [],
  useRealApi: USE_REAL_API,
  loginError: null,

  loadSession: async () => {
    if (USE_REAL_API) {
      try {
        const response = await fetch('/api/auth/session', { credentials: 'include' })
        if (!response.ok) throw new Error(`Session check failed (${response.status})`)
        const data = (await response.json()) as {
          user: Record<string, unknown>
          client_config: Partial<ClientConfig>
          messages: string[]
          org_name?: string
          org_slug?: string
        }

        const cu = buildCurrentUser(data.user)
        set({
          currentUser: cu,
          isAuthenticated: true,
          isLoading: false,
          clientConfig: { ...defaultClientConfig, ...data.client_config },
          orgName: data.org_name ?? null,
          orgSlug: data.org_slug ?? null,
          messages: data.messages || [],
        })
      } catch (err) {
        console.warn('Session load failed:', err)
        set({ currentUser: null, isAuthenticated: false, isLoading: false })
      }
    } else {
      if (readSignedOut()) {
        setMockSession(false)
        set({ currentUser: null, isAuthenticated: false, isLoading: false })
        return
      }
      await new Promise((r) => setTimeout(r, 100))
      const cu = buildMockCurrentUser(mockCurrentUser)
      setMockSession(true)
      set({
        currentUser: cu,
        isAuthenticated: true,
        isLoading: false,
        messages: [],
      })
    }
  },

  requireSession: async () => {
    const state = get()
    if (state.isAuthenticated && state.currentUser) return true
    await get().loadSession()
    return get().isAuthenticated
  },

  login: async (email: string, password?: string) => {
    set({ loginError: null })

    if (USE_REAL_API) {
      const outcome = await signInThrough(
        '/api/auth/login',
        { email, password },
        () => get().loadSession(),
        () => get().isAuthenticated
      )
      if (!outcome.ok) {
        set({ loginError: outcome.error })
        return false
      }
      return true
    } else {
      const user = mockUsers.find((u) => u.email === email)
      if (!user || user.is_disabled) {
        set({ loginError: 'No account with that email in the mock data.' })
        return false
      }
      const cu = buildMockCurrentUser(user)
      writeSignedOut(false)
      setMockSession(true)
      set({ currentUser: cu, isAuthenticated: true, isLoading: false })
      return true
    }
  },

  loginAsDemo: async (persona: DemoPersona) => {
    set({ loginError: null })

    if (!USE_REAL_API) return get().login(persona.email)

    const outcome = await signInThrough(
      '/api/auth/demo',
      { persona: persona.id },
      () => get().loadSession(),
      () => get().isAuthenticated
    )
    if (!outcome.ok) {
      set({ loginError: outcome.error })
      return false
    }
    return true
  },

  logout: async () => {
    if (USE_REAL_API) {
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
        })
        if (!response.ok) return false
      } catch {
        return false
      }
    } else {
      writeSignedOut(true)
      setMockSession(false)
    }
    set({ currentUser: null, isAuthenticated: false, isLoading: false, loginError: null })
    return true
  },

  setApiKey: () => {
    if (USE_REAL_API) {
      return
    }
    const cu = buildMockCurrentUser(mockCurrentUser)
    const viewOnly = buildCurrentUser({
      ...cu,
      permissions: ['view_query'],
    })
    set({ currentUser: viewOnly, isAuthenticated: true, isLoading: false })
  },
}))

export function hydrateSession(initial: InitialSession): void {
  if (initial === null) return

  if (initial.status === 'anonymous') {
    useAuthStore.setState({ currentUser: null, isAuthenticated: false, isLoading: false })
    return
  }

  const { payload } = initial
  try {
    useAuthStore.setState({
      currentUser: buildCurrentUser(payload.user),
      isAuthenticated: true,
      isLoading: false,
      clientConfig: { ...defaultClientConfig, ...payload.client_config },
      orgName: payload.org_name ?? null,
      orgSlug: payload.org_slug ?? null,
      messages: payload.messages || [],
    })
  } catch (err) {
    console.warn('Discarding an unusable server session payload:', err)
  }
}
