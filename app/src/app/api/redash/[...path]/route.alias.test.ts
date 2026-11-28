import { describe, expect, it } from 'vitest'

import * as alias from './route'
import * as canonical from '../../node/[...path]/route'

const HTTP_METHOD_NAME = /^[A-Z]+$/

function methodHandlerNames(moduleExports: Record<string, unknown>) {
  return Object.keys(moduleExports).filter(
    (key) => key !== 'dynamic' && HTTP_METHOD_NAME.test(key) && typeof moduleExports[key] === 'function',
  )
}

describe('the /api/redash alias', () => {
  it('re-exports every HTTP method handler the canonical /api/node route exports', () => {
    const canonicalMethods = methodHandlerNames(canonical as unknown as Record<string, unknown>)
    const aliasExports = alias as unknown as Record<string, unknown>

    expect(canonicalMethods.length).toBeGreaterThan(0)

    for (const methodName of canonicalMethods) {
      expect(aliasExports[methodName]).toBe((canonical as unknown as Record<string, unknown>)[methodName])
    }
  })

  it('does not export a handler the canonical route no longer has', () => {
    const aliasMethods = methodHandlerNames(alias as unknown as Record<string, unknown>)
    const canonicalExports = canonical as unknown as Record<string, unknown>

    for (const methodName of aliasMethods) {
      expect(canonicalExports).toHaveProperty(methodName)
    }
  })

  it('keeps `dynamic` equal to the canonical route, declared as a literal', () => {
    expect(alias.dynamic).toBe(canonical.dynamic)
  })
})
