'use client'

import { useCallback, useSyncExternalStore } from 'react'

const KEY = 'sidebarCollapsed'

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function getSnapshot(): boolean {
  return window.localStorage.getItem(KEY) === '1'
}

function getServerSnapshot(): boolean {
  return false
}

export function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const toggle = useCallback(() => {
    window.localStorage.setItem(KEY, collapsed ? '0' : '1')
    for (const listener of listeners) listener()
  }, [collapsed])

  return [collapsed, toggle]
}
