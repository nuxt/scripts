import type { Server } from 'node:http'
import { createServer } from 'node:http'
import { createApp, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { rawFetchMock } = vi.hoisted(() => ({ rawFetchMock: vi.fn() }))

// Like Nitro with swr: an expired entry is served stale while it revalidates,
// and a failed revalidation keeps the stale entry.
vi.mock('#nuxt-scripts/nitro', () => ({
  defineCachedFunction: (handler: (...args: any[]) => any, options: any) => {
    const store = new Map<string, { value: unknown, expires: number }>()
    return async (...args: any[]) => {
      const key = options.getKey(...args)
      const entry = store.get(key)
      const refresh = async () => {
        const value = await handler(...args)
        store.set(key, { value, expires: Date.now() + options.maxAge * 1000 })
        return value
      }
      if (!entry)
        return refresh()
      if (Date.now() >= entry.expires) {
        await refresh().catch(() => {
          // Nitro logs a failed revalidation and keeps serving the stale entry.
        })
      }
      return entry.value
    }
  },
  useRuntimeConfig: () => ({}),
}))

vi.mock('ofetch', () => ({
  createFetch: vi.fn(() => Object.assign(vi.fn(), { raw: rawFetchMock })),
}))

const xEmbedHandler = (await import('../../packages/script/src/runtime/server/x-embed')).default

function syndicationJson(body: unknown) {
  return {
    _data: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify(body)))
        controller.close()
      },
    }),
    headers: new Headers({ 'content-type': 'application/json' }),
    status: 200,
  }
}

// Shape returned by the syndication API for a deleted or protected post.
const TOMBSTONE = {
  __typename: 'TweetTombstone',
  tombstone: { text: { text: 'This Post is from an account that no longer exists.', entities: [], rtl: false } },
}

const TWEET = {
  __typename: 'Tweet',
  id_str: '20',
  text: 'just setting up my twttr',
  created_at: '2006-03-21T20:50:14.000Z',
  favorite_count: 1,
  conversation_count: 0,
  user: { name: 'jack', screen_name: 'jack', profile_image_url_https: 'https://pbs.twimg.com/profile_images/1/a.jpg' },
}

describe('x embed handler', () => {
  let server: Server
  let port: number

  beforeAll(async () => {
    const app = createApp()
    app.use(xEmbedHandler as any)
    server = createServer(toNodeListener(app))
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    port = (server.address() as { port: number }).port
  })

  beforeEach(() => {
    rawFetchMock.mockReset()
  })

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
  })

  function requestTweet(id: string) {
    return fetch(`http://127.0.0.1:${port}/_scripts/embed/x?id=${id}`)
  }

  it('returns the tweet', async () => {
    rawFetchMock.mockResolvedValue(syndicationJson(TWEET))

    const res = await requestTweet('20')
    expect(res.status).toBe(200)
    expect((await res.json()).user.screen_name).toBe('jack')
  })

  it('answers 404 for a tombstoned tweet', async () => {
    rawFetchMock.mockResolvedValue(syndicationJson(TOMBSTONE))

    expect((await requestTweet('21')).status).toBe(404)
  })

  it('answers 404 for an empty tweet body', async () => {
    rawFetchMock.mockResolvedValue(syndicationJson({}))

    expect((await requestTweet('22')).status).toBe(404)
  })

  it('stops serving a cached tweet once it becomes protected', async () => {
    rawFetchMock.mockResolvedValue(syndicationJson(TWEET))
    expect((await requestTweet('23')).status).toBe(200)

    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60 * 1000)
    rawFetchMock.mockResolvedValue(syndicationJson(TOMBSTONE))
    await requestTweet('23')
    expect((await requestTweet('23')).status).toBe(404)
    vi.restoreAllMocks()
  })
})
