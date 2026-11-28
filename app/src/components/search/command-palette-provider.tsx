'use client'

import { Suspense, lazy, useMemo, useState } from 'react'
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts'

const CommandPalette = lazy(() =>
  import('@/components/search/command-palette').then((m) => ({ default: m.CommandPalette }))
)

export function CommandPaletteProvider() {
  const [open, setOpen] = useState(false)
  const [everOpened, setEverOpened] = useState(false)

  const shortcuts = useMemo(
    () => ({
      'mod+k': () => {
        setEverOpened(true)
        setOpen((prev) => !prev)
      },
    }),
    []
  )
  useKeyboardShortcuts(shortcuts)

  if (!everOpened) return null

  return (
    <Suspense fallback={null}>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </Suspense>
  )
}
