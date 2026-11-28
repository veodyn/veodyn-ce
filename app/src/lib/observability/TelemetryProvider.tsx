'use client'

import type React from 'react'
import { useEffect } from 'react'
import { markReady } from './capture'
import { installConsoleForwarding } from './consoleForwarding'
import { installGlobalHandlers } from './errorForwarding'
import { APP_NAME } from './events'
import { sessionRecordingOptions } from './replayMasking'
import { scrubEvent } from './scrub'
import { doNotTrackEnabled, type TelemetryClientConfig, telemetryEnabled } from './telemetryConfig'

export function TelemetryProvider({
  config,
  children,
}: {
  config: TelemetryClientConfig
  children: React.ReactNode
}): React.ReactNode {
  const { key, host, release, commit, org, disabled, consoleForwarding } = config

  useEffect(() => {
    if (!telemetryEnabled({ key, host, disabled }) || doNotTrackEnabled()) return

    let cancelled = false
    let teardown = () => {
      cancelled = true
    }

    void import('posthog-js').then(({ default: posthog }) => {
      if (cancelled) return
      posthog.init(key, {
        api_host: host,
        person_profiles: 'identified_only',
        autocapture: true,
        capture_pageview: 'history_change',
        capture_pageleave: true,
        session_recording: sessionRecordingOptions,
        before_send: (event) => {
          try {
            return scrubEvent(event)
          } catch {
            return event
          }
        },
        loaded: (ph) => ph.register({ app: APP_NAME, release, commit, org }),
      })
      markReady(posthog)
      const uninstallErrors = installGlobalHandlers()
      const uninstallConsole = consoleForwarding ? installConsoleForwarding() : () => {}
      teardown = () => {
        uninstallErrors()
        uninstallConsole()
        markReady(null)
      }
    })

    return () => teardown()
  }, [key, host, release, commit, org, disabled, consoleForwarding])

  return children
}
