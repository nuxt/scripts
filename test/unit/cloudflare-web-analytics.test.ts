import { describe, expect, it, vi } from 'vitest'
import { useScriptCloudflareWebAnalytics } from '../../packages/script/src/runtime/registry/cloudflare-web-analytics'

const mocks = vi.hoisted(() => ({
  useExternalRegistryScript: vi.fn((_key: string, factory: (o: any) => any, options: any) => factory(options)),
}))

vi.mock('../../packages/script/src/runtime/utils', () => ({
  useExternalRegistryScript: mocks.useExternalRegistryScript,
}))

const token = '12ee46bf598b45c2868bbc07a3073f58'

function beacon(options: Record<string, unknown>) {
  const definition = useScriptCloudflareWebAnalytics(options as any) as any
  return JSON.parse(definition.scriptInput['data-cf-beacon'])
}

describe('cloudflare web analytics', () => {
  it('enables SPA tracking by default', () => {
    expect(beacon({ token })).toEqual({ token, spa: true })
  })

  it('honors spa: false', () => {
    expect(beacon({ token, spa: false })).toEqual({ token, spa: false })
  })
})
