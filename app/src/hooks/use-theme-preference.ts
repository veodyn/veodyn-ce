'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import {
  DARK_MEDIA_QUERY,
  DEFAULT_THEME_PREFERENCE,
  THEME_STORAGE_KEY,
  isThemePreference,
  resolveTheme,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme-preference'

const listeners = new Set<() => void>()

function subscribePreference(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function preferenceSnapshot(): ThemePreference {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
  return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE
}

function darkMedia(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(DARK_MEDIA_QUERY) : null
}

function subscribeSystem(listener: () => void): () => void {
  const media = darkMedia()
  if (!media) return () => {}
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

function systemSnapshot(): boolean {
  return darkMedia()?.matches ?? false
}

function serverPreference(): ThemePreference {
  return DEFAULT_THEME_PREFERENCE
}

function serverSystemPrefersDark(): boolean {
  return false
}

export interface ThemePreferenceState {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (next: ThemePreference) => void
}

export function useThemePreference(): ThemePreferenceState {
  const preference = useSyncExternalStore(
    subscribePreference,
    preferenceSnapshot,
    serverPreference
  )
  const systemPrefersDark = useSyncExternalStore(
    subscribeSystem,
    systemSnapshot,
    serverSystemPrefersDark
  )

  const setPreference = useCallback((next: ThemePreference) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
    for (const listener of listeners) listener()
  }, [])

  return { preference, resolved: resolveTheme(preference, systemPrefersDark), setPreference }
}

export function useApplyTheme(theme: ResolvedTheme): void {
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.setAttribute('data-theme', theme)
  }, [theme])
}
