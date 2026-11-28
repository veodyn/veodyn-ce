'use client'

import { toast } from 'sonner'
import { capture, currentRoute } from '@/lib/observability/capture'
import { EVENTS } from '@/lib/observability/events'

export function useToast() {
  return {
    success: (message: string) => toast.success(message, { id: `success:${message}` }),
    error: (message: string, opts?: { errorId?: string }) => {
      capture(EVENTS.errorShown, {
        message,
        errorId: opts?.errorId ?? '',
        route: currentRoute(),
      })
      return toast.error(message, { id: `error:${message}` })
    },
    info: (message: string) => toast.info(message, { id: `info:${message}` }),
    warning: (message: string) => toast.warning(message, { id: `warning:${message}` }),
  }
}
