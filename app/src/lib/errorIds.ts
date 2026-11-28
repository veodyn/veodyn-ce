export const ErrorIds = {
  CFG_ENV_MISSING: 'E_CFG_001',
  CFG_ENV_INVALID: 'E_CFG_002',

  UP_UNREACHABLE: 'E_UP_001',
  UP_TIMEOUT: 'E_UP_002',
  UP_BAD_STATUS: 'E_UP_003',
  UP_BAD_SHAPE: 'E_UP_004',

  API_BAD_REQUEST: 'E_API_001',
  API_NOT_FOUND: 'E_API_002',
  API_UPSTREAM_FAILED: 'E_API_003',
  API_FEED_TOO_STALE: 'E_API_004',

  AUTH_NO_SESSION: 'E_AUTH_001',
  AUTH_FORBIDDEN: 'E_AUTH_002',
  AUTH_INTERNAL_KEY_UNGATED: 'E_AUTH_003',

  UI_VIZ_RENDER_FAILED: 'E_UI_001',
  UI_VIZ_GEOJSON_FAILED: 'E_UI_002',

  SEARCH_SOURCE_FAILED: 'E_SEARCH_001',
  SEARCH_SOURCE_UNAVAILABLE: 'E_SEARCH_002',

  SLOT_UNAVAILABLE: 'E_SLOT_001',

  PROPOSAL_KIND_UNSUPPORTED: 'E_PROPOSAL_001',
  PROPOSAL_CARD_UNAVAILABLE: 'E_PROPOSAL_002',

  CHAT_TOOL_CARD_UNAVAILABLE: 'E_CHATTOOL_001',

  MOCK_DATA_UNAVAILABLE: 'E_MOCK_001',

  CATALOG_FETCH_FAILED: 'E_CATALOG_001',

  PUBLISHED_FEED_REQUEST_FAILED: 'E_PUBFEED_001',

  CONNECTOR_REQUEST_FAILED: 'E_CONNECTOR_001',

  KPI_FETCH_FAILED: 'E_KPI_001',

  FAVORITES_REQUEST_FAILED: 'E_FAVORITE_001',

  REPORT_FETCH_FAILED: 'E_REPORT_001',
  REPORT_SNAPSHOT_INCOMPLETE: 'E_REPORT_002',
  REPORT_RETRY_STALE: 'E_REPORT_003',
  REPORT_PATCH_FORBIDDEN: 'E_REPORT_004',
  REPORT_EDIT_LOCKED: 'E_REPORT_005',
  REPORT_NOTE_REQUIRED: 'E_REPORT_006',
  REPORT_WRITE_UNCERTAIN: 'E_REPORT_007',
  REPORT_WRITE_BLOCKED: 'E_REPORT_008',
  REPORT_BLOCK_UNSOURCED: 'E_REPORT_009',
  REPORT_DELETE_FAILED: 'E_REPORT_010',

  AI_REQUEST_FAILED: 'E_AI_001',
  AI_SPEC_INVALID: 'E_AI_002',
  AI_WRITTEN_QUERY_UNRUNNABLE: 'E_AI_003',
  AI_WRITTEN_QUERY_COLUMN_MISSING: 'E_AI_004',
  AI_CHAT_UNAVAILABLE: 'E_AI_005',
  AI_CHAT_STREAM_INVALID: 'E_AI_006',
  AI_CHAT_QUERY_FAILED: 'E_AI_007',

  QUERY_NOT_IN_MOCK: 'E_QUERY_001',

} as const

export type ErrorId = (typeof ErrorIds)[keyof typeof ErrorIds]

export class AppError extends Error {
  readonly id: ErrorId
  readonly context: Record<string, unknown>

  constructor(id: ErrorId, message: string, context: Record<string, unknown> = {}) {
    super(message)
    this.id = id
    this.context = context
    this.name = 'AppError'
  }

  toLogLine(): string {
    const ctx = Object.entries(this.context)
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join(' ')
    return `[${this.id}] ${this.message}${ctx ? ' ' + ctx : ''}`
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError
}
