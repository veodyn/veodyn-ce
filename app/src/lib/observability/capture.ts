import { redactPath } from './redactPath'
import { scrubProperties } from './scrub'

export interface TelemetryUser {
  id: string
  name: string
  email: string
}

export interface TelemetryClient {
  capture: (name: string, props?: Record<string, unknown>) => void
  captureException: (error: unknown, ctx?: Record<string, unknown>) => void
  identify: (id: string, props?: Record<string, unknown>) => void
  reset: () => void
}

let client: TelemetryClient | null = null
let warned = false
let pendingIdentity: TelemetryUser | null = null

const MAX_BUFFERED = 50
type BufferedEvent =
  | { kind: 'capture'; name: string; props: Record<string, unknown> }
  | { kind: 'exception'; error: unknown; ctx: Record<string, unknown> }
let buffered: BufferedEvent[] = []

function buffer(event: BufferedEvent): void {
  if (buffered.length >= MAX_BUFFERED) buffered.shift()
  buffered.push(event)
}

function failOpen(e: unknown): void {
  if (warned) return
  warned = true
  console.warn('[telemetry] capture failed, telemetry degraded', e)
}

function doIdentify(u: TelemetryUser): void {
  if (!client) return
  try {
    client.identify(u.id, { name: u.name, email: u.email })
  } catch (e) {
    failOpen(e)
  }
}

export function markReady(next: TelemetryClient | null): void {
  client = next
  if (!next) {
    buffered = []
    return
  }
  if (pendingIdentity !== null) doIdentify(pendingIdentity)
  const replay = buffered
  buffered = []
  for (const event of replay) {
    if (event.kind === 'capture') send(event.name, event.props)
    else sendException(event.error, event.ctx)
  }
}

export function currentRoute(): string {
  return typeof window === 'undefined' ? '' : redactPath(window.location.pathname)
}

function send(name: string, props: Record<string, unknown>): void {
  try {
    client?.capture(name, props)
  } catch (e) {
    failOpen(e)
  }
}

function sendException(error: unknown, ctx: Record<string, unknown>): void {
  try {
    client?.captureException(error, ctx)
  } catch (e) {
    failOpen(e)
  }
}

export function capture(name: string, props: Record<string, unknown> = {}): void {
  const scrubbed = scrubProperties(props)
  if (!client) {
    buffer({ kind: 'capture', name, props: scrubbed })
    return
  }
  send(name, scrubbed)
}

export function captureException(error: unknown, ctx: Record<string, unknown> = {}): void {
  const scrubbed = scrubProperties(ctx)
  if (!client) {
    buffer({ kind: 'exception', error, ctx: scrubbed })
    return
  }
  sendException(error, scrubbed)
}

export function identifyUser(u: TelemetryUser): void {
  pendingIdentity = u
  if (!client) return
  doIdentify(u)
}

export function resetIdentity(): void {
  pendingIdentity = null
  if (!client) return
  try {
    client.reset()
  } catch (e) {
    failOpen(e)
  }
}
