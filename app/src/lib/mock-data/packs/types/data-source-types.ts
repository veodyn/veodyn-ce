export interface ConfigSchemaProperty {
  type: string
  title?: string
  default?: unknown
  required?: boolean
  order?: number
  description?: string
}

export interface MockDataSourceType {
  type: string
  name: string
  configuration_schema: {
    type: 'object'
    properties: Record<string, ConfigSchemaProperty>
    order: string[]
    required: string[]
    secret: string[]
  }
}
