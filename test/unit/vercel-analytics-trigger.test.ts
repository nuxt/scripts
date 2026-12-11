import { describe, expect, it, vi } from 'vitest'
import { useScriptVercelAnalytics } from '../../packages/script/src/runtime/registry/vercel-analytics'

const mocks = vi.hoisted(() => ({
  useRegistryScript: vi.fn((_key: string, factory: (o: any) => any, options: any) => factory(options || {})),
}))

vi.mock('../../packages/script/src/runtime/utils', () => ({
  useRegistryScript: mocks.useRegistryScript,
}))

function trigger(options?: Record<string, unknown>) {
  const definition = useScriptVercelAnalytics(options as any) as any
  return definition.scriptOptions.trigger
}

describe('vercel analytics trigger', () => {
  it('loads on the client by default', () => {
    expect(trigger()).toBe('client')
    expect(trigger({})).toBe('client')
  })

  it('honors a trigger passed by the caller', () => {
    expect(trigger({
      scriptOptions: { trigger: 'manual' },
    })).toBe('manual')
    const consent = Promise.resolve()
    expect(trigger({
      scriptOptions: { trigger: consent },
    })).toBe(consent)
  })

  it('loads a server trigger on the client so beforeSend is registered first', () => {
    expect(trigger({
      scriptOptions: { trigger: 'server' },
    })).toBe('client')
  })
})
