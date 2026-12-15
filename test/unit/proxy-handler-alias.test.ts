import type { Server } from 'node:http'
import { createServer } from 'node:http'
import { createApp, toNodeListener } from 'h3'
import { useServerHooks } from 'nuxt/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Issue #814: proxy paths may use opaque/custom aliases instead of the verbatim
 * third-party hostname. The handler must resolve `alias → real domain` before
 * validating the allowlist and forwarding upstream.
 */

vi.mock('#nuxt-scripts/nitro', () => ({
  useRuntimeConfig: () => ({
    'nuxt-scripts-proxy': {
      proxyPrefix: '/_scripts/p',
      domainPrivacy: {
        'analytics.internal.example.com': false,
        'invalid host.example.com': false,
      },
      aliasToDomain: {
        a1b2c3d4: 'analytics.internal.example.com',
        invalid: 'invalid host.example.com',
      },
      privacy: false,
      debug: false,
    },
  }),
}))

vi.mock('../../packages/script/src/runtime/server/utils/network-host', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../packages/script/src/runtime/server/utils/network-host')>()
  return {
    ...actual,
    createPublicNetworkDispatcher: async () => ({
      fetch: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
      close: async () => {},
    }),
  }
})

describe('proxy handler - path aliases (#814)', () => {
  let proxyServer: Server
  let proxyPort: number
  let upstreamServer: Server
  let upstreamPort: number
  let realFetch: typeof globalThis.fetch
  let lastTargetUrl = ''

  beforeAll(async () => {
    upstreamServer = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('{}')
    })
    await new Promise<void>(resolve => upstreamServer.listen(0, resolve))
    upstreamPort = (upstreamServer.address() as any).port

    realFetch = globalThis.fetch
    globalThis.fetch = async (input: any, init?: any) => {
      const reqUrl = typeof input === 'string'
        ? input
        : input.url
      lastTargetUrl = reqUrl
      const url = new URL(reqUrl)
      if (url.hostname === 'analytics.internal.example.com') {
        const redirected = `http://127.0.0.1:${upstreamPort}${url.pathname}${url.search}`
        return realFetch(redirected, { ...init, headers: {} })
      }
      return realFetch(input, init)
    }

    const mod = await import('../../packages/script/src/runtime/server/proxy-handler')
    const app = createApp()
    app.use(mod.default)
    proxyServer = createServer(toNodeListener(app))
    await new Promise<void>(resolve => proxyServer.listen(0, resolve))
    proxyPort = (proxyServer.address() as any).port
  })

  beforeEach(() => {
    lastTargetUrl = ''
  })

  afterAll(() => {
    if (realFetch)
      globalThis.fetch = realFetch
    upstreamServer?.close()
    proxyServer?.close()
  })

  async function get(path: string) {
    return realFetch(`http://127.0.0.1:${proxyPort}${path}`)
  }

  it('resolves an alias segment back to the real upstream domain', async () => {
    const res = await get('/_scripts/p/a1b2c3d4/api/send?x=1')
    expect(res.status).toBe(200)
    expect(lastTargetUrl).toBe('https://analytics.internal.example.com/api/send?x=1')
  })

  it('emits the proxy hook with the resolved upstream URL', async () => {
    const hook = vi.fn()
    const unhook = (useServerHooks().hook as (name: string, handler: (ctx: unknown) => void) => () => void)('nuxt-scripts:proxy', hook)
    await get('/_scripts/p/a1b2c3d4/api/send?x=1')
    unhook()
    expect(hook).toHaveBeenCalledOnce()
    expect(hook).toHaveBeenCalledWith(expect.objectContaining({
      method: 'GET',
      targetUrl: 'https://analytics.internal.example.com/api/send?x=1',
    }))
  })

  it('preserves the query on an aliased request to the upstream root', async () => {
    const res = await get('/_scripts/p/a1b2c3d4?folder=a%2Fb&tag=one&tag=two')
    expect(res.status).toBe(200)
    expect(lastTargetUrl).toBe('https://analytics.internal.example.com/?folder=a%2Fb&tag=one&tag=two')
  })

  it('still accepts verbatim-hostname paths (alias is opt-in per request)', async () => {
    const res = await get('/_scripts/p/analytics.internal.example.com/api/send')
    expect(res.status).toBe(200)
    expect(lastTargetUrl).toBe('https://analytics.internal.example.com/api/send')
  })

  it('rejects an unknown alias segment that is not in the allowlist', async () => {
    const res = await get('/_scripts/p/deadbeef/api/send')
    expect(res.status).toBe(403)
  })

  it('rejects an alias with an invalid upstream hostname before fetching', async () => {
    const res = await get('/_scripts/p/invalid/api/send')
    expect(res.status).toBe(403)
    expect(lastTargetUrl).toBe('')
  })

  it('rejects a crafted segment matching a prototype member (no 500)', async () => {
    // `aliasToDomain['toString']` would be Object.prototype.toString without the
    // own-property guard, breaking allowlist matching and 500-ing.
    const res = await get('/_scripts/p/toString/api/send')
    expect(res.status).toBe(403)
  })
})
