import { createResolver } from '@nuxt/kit'
import { $fetch, setup, url } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)
const sdkDownloads = new Set<string>()

// End-to-end coverage for proxy path aliases (#814). Builds a real app with
// `scripts.proxy.alias` set and verifies the full module wiring: the alias reaches
// both the auto-injected endpoint config and the runtime proxy handler.
await setup({
  rootDir: resolve('../fixtures/proxy-alias'),
  build: true,
  nuxtConfig: {
    scripts: {
      registry: {
        rybbitAnalytics: [{ siteId: 'test' }, { proxy: true, trigger: 'manual' }],
      },
      assets: {
        cacheMaxAge: -1,
        fetchOptions: {
          onRequest(context) {
            sdkDownloads.add(String(context.request))
            context.request = 'data:application/javascript,/* fixture SDK */'
          },
        },
      },
    },
  },
})

describe('proxy path aliases', () => {
  it('auto-injects the aliased endpoint instead of the real hostname', async () => {
    // app.vue renders the resolved Plausible endpoint from public runtime config.
    const html = await $fetch('/')
    expect(html).toContain('https://t.example.test/_scripts/p/pl/api/event')
    // the real hostname must never appear in the proxy path
    expect(html).not.toContain('/_scripts/p/plausible.io')
  })

  it('puts the Google Analytics proxy endpoint on proxy.origin', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<div id="ga-endpoint">https://t.example.test/_scripts/p/www.google-analytics.com</div>')
  })

  it('downloads Rybbit from upstream and publishes its browser proxy endpoint', async () => {
    const html = await $fetch<string>('/')
    expect(sdkDownloads).toEqual(new Set(['https://app.rybbit.io/api/script.js']))
    expect(html).toContain('<div id="rybbit-host">https://t.example.test/_scripts/p/app.rybbit.io/api</div>')
  })

  it('rejects an unknown alias segment (reverse map is consulted)', async () => {
    const res = await fetch(url('/_scripts/p/not-a-real-alias/api/event'))
    expect(res.status).toBe(403)
  })

  it('keeps PostHog direct when Plausible opts in', async () => {
    const html = await $fetch('/')
    expect(html).toContain('<div id="posthog-host">DIRECT_POSTHOG</div>')
  })

  it('runs Nitro runtime helpers locally', async () => {
    const result = await $fetch('/api/nitro-runtime')
    expect(result).toEqual({ app: true, cached: 'ok', config: true })
  })

  it('resolves the alias back to the real domain instead of 403ing', async () => {
    // `pl` resolves to plausible.io and is proxied upstream. Whatever the upstream
    // returns (or a 502 if unreachable), it must not be our allowlist 403.
    const res = await fetch(url('/_scripts/p/pl/api/event'), {
      method: 'POST',
      body: '{}',
      headers: { 'content-type': 'application/json' },
    })
    expect(res.status).not.toBe(403)
  }, 30000)
})
