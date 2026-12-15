import type { EventEmitter } from 'node:events'
import { Buffer } from 'node:buffer'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { setupStandaloneApi } from '../../packages/script/src/devtools'

type TestRequest = PassThrough & { method: string, headers: Record<string, string> }
type Middleware = (req: TestRequest, res: TestResponse) => void

interface TestResponse extends EventEmitter {
  statusCode: number
  setHeader: ReturnType<typeof vi.fn>
  end: ReturnType<typeof vi.fn>
}

function createResponse(onEnd?: (body?: string) => void): TestResponse {
  return {
    statusCode: 0,
    setHeader: vi.fn(),
    end: vi.fn(onEnd),
  } as unknown as TestResponse
}

function createRequest(method: string, headers: Record<string, string> = {}): TestRequest {
  return Object.assign(new PassThrough(), { method, headers })
}

function setupMiddleware(): Middleware {
  let serverCreated: ((server: any) => void) | undefined
  let middleware: Middleware | undefined
  setupStandaloneApi({
    hook(name: string, callback: (server: any) => void) {
      if (name === 'vite:serverCreated')
        serverCreated = callback
    },
  } as any)
  serverCreated?.({
    middlewares: {
      use(_route: string, handler: Middleware) {
        middleware = handler
      },
    },
  })
  return middleware!
}

async function post(middleware: Middleware, body: string, headers: Record<string, string>) {
  const res = createResponse()
  const done = new Promise<void>((resolve) => {
    res.end.mockImplementation(() => resolve())
  })
  const req = createRequest('POST', headers)
  middleware(req, res)
  req.end(body)
  await done
  return res
}

function get(middleware: Middleware, headers: Record<string, string> = {}) {
  let body = ''
  const res = createResponse(value => body = value || '')
  middleware(createRequest('GET', headers), res)
  return {
    res,
    state: JSON.parse(body),
  }
}

function allowOriginHeader(res: TestResponse) {
  return res.setHeader.mock.calls.find(([name]) => String(name).toLowerCase() === 'access-control-allow-origin')?.[1]
}

describe('standalone devtools state API', () => {
  it('decodes JSON after joining UTF-8 chunks', async () => {
    const middleware = setupMiddleware()
    const payload = Buffer.from(JSON.stringify({
      scripts: {
        sdk: { label: 'A🌏B' },
      },
    }))
    const emojiOffset = payload.indexOf(Buffer.from('🌏'))
    const splitOffset = emojiOffset + 2
    const request = createRequest('POST', { 'content-type': 'application/json' })
    const posted = new Promise<void>((resolve) => {
      middleware(request, createResponse(() => resolve()))
    })
    request.write(payload.subarray(0, splitOffset))
    request.end(payload.subarray(splitOffset))
    await posted

    expect(get(middleware).state.scripts.sdk.label).toBe('A🌏B')
  })

  it('does not let other websites read the state', () => {
    const middleware = setupMiddleware()
    for (const origin of ['https://evil.example', 'http://localhost.evil.example', 'null'])
      expect(allowOriginHeader(get(middleware, { origin }).res)).toBeUndefined()
  })

  it('allows the standalone devtools UI on a local origin to read the state', () => {
    const middleware = setupMiddleware()
    for (const origin of [
      'http://localhost:3030',
      'http://127.0.0.1:3030',
      'http://[::1]:3030',
      'http://devtools.localhost',
    ])
      expect(allowOriginHeader(get(middleware, { origin }).res)).toBe(origin)
  })

  it('rejects state writes that are not JSON requests', async () => {
    const middleware = setupMiddleware()
    const body = JSON.stringify({
      scripts: { injected: {} },
    })
    const res = await post(middleware, body, { 'content-type': 'text/plain', 'origin': 'https://evil.example' })

    expect(res.statusCode).toBe(415)
    expect(get(middleware).state.scripts).toEqual({})
  })

  it('accepts JSON state writes with a charset parameter', async () => {
    const middleware = setupMiddleware()
    const body = JSON.stringify({
      scripts: { sdk: {} },
    })
    const res = await post(middleware, body, { 'content-type': 'Application/JSON; charset=utf-8' })

    expect(res.statusCode).toBe(200)
    expect(get(middleware).state.scripts).toEqual({ sdk: {} })
  })
})
