import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { PublicNetworkDispatcher } from '../../packages/script/src/runtime/server/utils/network-host'
import { Buffer } from 'node:buffer'
import { createServer, request as httpRequest } from 'node:http'
import { gzipSync, zstdCompressSync } from 'node:zlib'
import { createApp, toNodeListener } from 'h3'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createNetworkDispatcher } from '../../packages/script/src/runtime/server/utils/network-dispatcher.node'

const SCRIPT = 'window.vendor = true'

const upstream = vi.hoisted(() => ({ origin: '', dispatcher: undefined as PublicNetworkDispatcher | undefined, acceptEncoding: '' as string | undefined }))

vi.mock('#nuxt-scripts/nitro', () => ({
  useRuntimeConfig: () => ({
    'nuxt-scripts-proxy': {
      proxyPrefix: '/_scripts/p',
      domainPrivacy: { 'vendor.test': false },
      debug: false,
    },
  }),
}))

// Route the proxy's real Node dispatcher to the local upstream instead of https://vendor.test.
vi.mock('../../packages/script/src/runtime/server/utils/network-host', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../packages/script/src/runtime/server/utils/network-host')>()
  return {
    ...actual,
    createPublicNetworkDispatcher: async () => ({
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input))
        return upstream.dispatcher!.fetch(`${upstream.origin}${url.pathname}`, init)
      },
      close: async () => {},
    }),
  }
})

describe('proxy handler - upstream content encoding', () => {
  let upstreamServer: Server
  let proxyServer: Server
  let proxyPort: number

  beforeAll(async () => {
    // Answers with zstd whenever the request offers it, like plausible.io does.
    upstreamServer = createServer((req, res) => {
      upstream.acceptEncoding = req.headers['accept-encoding']
      const accepted = String(req.headers['accept-encoding'] || '')
      if (accepted === 'identity') {
        res.writeHead(200, { 'content-type': 'text/javascript' })
        res.end(SCRIPT)
        return
      }
      if (accepted.includes('zstd')) {
        res.writeHead(200, { 'content-type': 'text/javascript', 'content-encoding': 'zstd' })
        res.end(zstdCompressSync(Buffer.from(SCRIPT)))
        return
      }
      res.writeHead(200, { 'content-type': 'text/javascript', 'content-encoding': 'gzip' })
      res.end(gzipSync(Buffer.from(SCRIPT)))
    })
    await new Promise<void>(resolve => upstreamServer.listen(0, '127.0.0.1', resolve))
    upstream.origin = `http://vendor.test:${(upstreamServer.address() as AddressInfo).port}`
    upstream.dispatcher = await createNetworkDispatcher(() => ((_hostname: string, options: any, callback: any) => (
      options?.all
        ? callback(null, [
            { address: '127.0.0.1', family: 4 },
          ])
        : callback(null, '127.0.0.1', 4)
    )) as any)

    const mod = await import('../../packages/script/src/runtime/server/proxy-handler')
    const app = createApp()
    app.use(mod.default)
    proxyServer = createServer(toNodeListener(app))
    await new Promise<void>(resolve => proxyServer.listen(0, '127.0.0.1', resolve))
    proxyPort = (proxyServer.address() as AddressInfo).port
  })

  afterAll(async () => {
    await upstream.dispatcher?.close()
    upstreamServer?.close()
    proxyServer?.close()
  })

  // Raw http.request, so the test sees the bytes the browser receives without client-side decoding.
  function proxyRequest(headers: Record<string, string>) {
    return new Promise<{ headers: Record<string, unknown>, body: Buffer }>((resolve, reject) => {
      const req = httpRequest({
        host: '127.0.0.1',
        port: proxyPort,
        path: '/_scripts/p/vendor.test/script.js',
        headers,
      }, (res) => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => resolve({
          headers: res.headers,
          body: Buffer.concat(chunks),
        }))
      })
      req.on('error', reject)
      req.end()
    })
  }

  it('returns a decoded body when the browser accepts zstd', async () => {
    const response = await proxyRequest({ 'accept-encoding': 'gzip, deflate, br, zstd' })
    expect(upstream.acceptEncoding).toBe('gzip, deflate, br')
    expect(response.headers['content-encoding']).toBeUndefined()
    expect(response.body.toString()).toBe(SCRIPT)
  })

  it('keeps an identity-only request uncompressed, as browsers send for byte ranges', async () => {
    const response = await proxyRequest({ 'accept-encoding': 'identity', 'range': 'bytes=0-5' })
    expect(upstream.acceptEncoding).toBe('identity')
    expect(response.body.toString()).toBe(SCRIPT)
  })
})
