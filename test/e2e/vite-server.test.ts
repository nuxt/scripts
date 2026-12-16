import { createRequire } from 'node:module'
import { createResolver } from '@nuxt/kit'
import { $fetch, url } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'
import { setupFixture } from '../utils/setup-fixture'

const { resolve } = createResolver(import.meta.url)
// `@nuxt/vite-server` serves `nuxt` server handlers from Nuxt 5 (https://github.com/nuxt/nuxt/pull/37480).
const servesServerHandlers = Number.parseInt(createRequire(import.meta.url)('nuxt/package.json').version, 10) >= 5

await setupFixture({
  rootDir: resolve('../fixtures/vite-server'),
  build: true,
})

describe('server builder without Nitro', () => {
  it('renders the app', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<div id="status">awaitingLoad</div>')
  })

  it('loads bundled scripts from their original URL', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js"')
    expect(html).not.toContain('/_scripts/assets/')
  })

  // TODO: drop `.fails` once Nuxt 4 support ends.
  ;(servesServerHandlers ? it : it.fails)('serves the proxy handler', async () => {
    const res = await fetch(url('/_scripts/p/not-a-real-alias/api/event'))
    expect(res.status).toBe(403)
  })
})
