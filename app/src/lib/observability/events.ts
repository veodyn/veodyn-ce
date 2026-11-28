export const EVENTS = {
  errorShown: 'app_error_shown',
  queryFailed: 'query_failed',
  vizRenderFailed: 'viz_render_failed',
  consoleForward: 'client_console',
} as const

export type EventName = (typeof EVENTS)[keyof typeof EVENTS]

export const APP_NAME = 'veodyn'
