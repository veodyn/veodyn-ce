'use client'

import { useCallback, useState } from 'react'

const STORAGE_KEY = 'queryEditorHeight'

export const DEFAULT_EDITOR_HEIGHT = 300
export const MIN_EDITOR_HEIGHT = 100
export const MAX_EDITOR_HEIGHT = 600

function readPersistedHeight(): number {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_HEIGHT
  const saved = localStorage.getItem(STORAGE_KEY)
  const parsed = saved ? parseInt(saved, 10) : NaN
  return Number.isFinite(parsed) ? parsed : DEFAULT_EDITOR_HEIGHT
}

export interface PersistedEditorHeight {
  defaultHeight: number
  onResize: (heightPx: number) => void
}

export function usePersistedEditorHeight(): PersistedEditorHeight {
  const [defaultHeight] = useState(readPersistedHeight)

  const onResize = useCallback((heightPx: number) => {
    if (typeof window === 'undefined') return
    localStorage.setItem(STORAGE_KEY, String(Math.round(heightPx)))
  }, [])

  return { defaultHeight, onResize }
}
