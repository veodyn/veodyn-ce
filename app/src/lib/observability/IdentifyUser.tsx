'use client'

import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { identifyUser, resetIdentity } from './capture'

export function IdentifyUser(): null {
  const id = useAuthStore((s) => s.currentUser?.id ?? null)
  const name = useAuthStore((s) => s.currentUser?.name ?? '')
  const email = useAuthStore((s) => s.currentUser?.email ?? '')

  useEffect(() => {
    if (id === null) {
      resetIdentity()
      return
    }
    identifyUser({ id: String(id), name, email })
  }, [id, name, email])

  return null
}
