export interface MockDestinationType {
  type: string
  name: string
  configuration_schema: {
    type: 'object'
    properties: Record<string, { type: string; title: string; default?: unknown }>
    required: string[]
    secret: string[]
  }
  icon: string
}
