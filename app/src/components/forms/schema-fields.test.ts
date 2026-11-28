import { describe, expect, it } from 'vitest'
import { schemaFields } from './schema-fields'

const SCHEMA = {
  properties: {
    api_base_url: { type: 'string', title: 'Regional API Base URL' },
    api_key: { type: 'string', title: 'Regional API Key (optional)' },
    request_timeout: { type: 'number', title: 'Request Timeout (seconds)', default: 30 },
    enable_historical_capture: { type: 'boolean', title: 'Historical capture', default: false },
    historical_retention_days: { type: 'number', title: 'Historical retention', default: 0 },
  },
  required: ['api_base_url'],
  secret: ['api_key'],
}

describe('schemaFields', () => {
  it('maps a boolean option to a checkbox field, not a text input', () => {
    const capture = schemaFields(SCHEMA).find((f) => f.name === 'enable_historical_capture')
    expect(capture).toMatchObject({ type: 'boolean', title: 'Historical capture', default: false })
  })

  it('keeps numbers numeric and secrets hidden', () => {
    const byName = Object.fromEntries(schemaFields(SCHEMA).map((f) => [f.name, f]))

    expect(byName.request_timeout).toMatchObject({ type: 'number', default: 30 })
    expect(byName.historical_retention_days.type).toBe('number')
    expect(byName.api_key.type).toBe('password')
    expect(byName.api_base_url).toMatchObject({ type: 'string', required: true })
    expect(byName.request_timeout.required).toBe(false)
  })

  it('masks a secret string, and leaves a declared boolean or number its own control', () => {
    const byName = Object.fromEntries(
      schemaFields({
        properties: {
          token: { type: 'string', title: 'Token' },
          loud: { type: 'boolean', title: 'Loud' },
          repeats: { type: 'number', title: 'Repeats' },
        },
        secret: ['token', 'loud', 'repeats'],
      }).map((f) => [f.name, f])
    )

    expect(byName.token.type).toBe('password')
    expect(byName.loud.type).toBe('boolean')
    expect(byName.repeats.type).toBe('number')
  })

  it('follows the schema order, leaving unlisted fields after the listed ones', () => {
    const names = schemaFields({ ...SCHEMA, order: ['request_timeout', 'api_base_url'] }).map(
      (f) => f.name
    )

    expect(names.slice(0, 2)).toEqual(['request_timeout', 'api_base_url'])
    expect(names).toHaveLength(5)
  })

  it('survives a schema with no properties, required or secret list', () => {
    expect(schemaFields(undefined)).toEqual([])
    expect(schemaFields({})).toEqual([])
    expect(schemaFields({ properties: { host: { type: 'string' } } })).toEqual([
      { name: 'host', title: 'host', type: 'string', default: undefined, required: false },
    ])
  })

  it("carries a field's description straight through from the schema", () => {
    const [field] = schemaFields({
      properties: {
        community: { type: 'string', title: 'SNMP Community String', description: 'Sent in cleartext.' },
      },
    })

    expect(field.description).toBe('Sent in cleartext.')
  })

  it('leaves description undefined when the schema has none', () => {
    const [field] = schemaFields({ properties: { host: { type: 'string', title: 'Host' } } })

    expect(field.description).toBeUndefined()
  })

  it('detects a JSON-shaped string field from its title and types it json, not string', () => {
    const [field] = schemaFields({
      properties: { default_devices: { type: 'string', title: 'Devices (JSON)' } },
    })

    expect(field.type).toBe('json')
  })

  it('does not mistype an ordinary string field as json', () => {
    const [field] = schemaFields({
      properties: { host: { type: 'string', title: 'Host' } },
    })

    expect(field.type).toBe('string')
  })

  it('a secret still wins over a json-shaped title', () => {
    const [field] = schemaFields({
      properties: { blob: { type: 'string', title: 'Secret Blob (JSON)' } },
      secret: ['blob'],
    })

    expect(field.type).toBe('password')
  })
})
