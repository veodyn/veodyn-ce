'use client'

import { useCallback, useMemo, useState } from 'react'
import type { MockQuery, MockQueryParameter } from '@/lib/mock-data'
import { detectParameterNames, syncParameters } from '@/lib/parameters/detect'
import { resolveParameterValues } from '@/lib/parameters/dynamic-dates'

export function useEditorParameters(
  queryText: string,
  existingQuery: MockQuery | null | undefined,
  setIsDirty: (dirty: boolean) => void
) {
  const [overrides, setOverrides] = useState<Record<string, MockQueryParameter>>({})
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [editing, setEditing] = useState<MockQueryParameter | null>(null)

  const parameters = useMemo(() => {
    const saved = existingQuery?.options?.parameters ?? []
    const base = syncParameters(saved, detectParameterNames(queryText))
    return base.map((p) => overrides[p.name] ?? p)
  }, [queryText, existingQuery, overrides])

  const executionValues = useCallback((): Record<string, unknown> => {
    const merged: Record<string, unknown> = {}
    for (const p of parameters) {
      merged[p.name] = p.name in values ? values[p.name] : p.value
    }
    return resolveParameterValues(parameters, merged, new Date())
  }, [parameters, values])

  const openSettings = useCallback((parameter: MockQueryParameter) => setEditing(parameter), [])
  const closeSettings = useCallback(() => setEditing(null), [])

  const saveSettings = useCallback(
    (parameter: MockQueryParameter) => {
      setOverrides((prev) => ({ ...prev, [parameter.name]: parameter }))
      setIsDirty(true)
    },
    [setIsDirty]
  )

  const applyValues = useCallback((next: Record<string, unknown>) => setValues(next), [])

  return {
    parameters,
    executionValues,
    applyValues,
    editing,
    openSettings,
    closeSettings,
    saveSettings,
  }
}
