import { createResolver } from '@nuxt/kit'
import { $fetch, url } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'
import { setupFixture } from '../utils/setup-fixture'

const { resolve } = createResolver(import.meta.url)

await setupFixture({
  rootDir: resolve('../fixtures/vite-server'),
  build: true,
})

describe('server builder without Nitro', () => {
  it('renders the app', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<div id="status">awaitingLoad</div>')
  })

  // TODO: `@nuxt/vite-server` does not serve module server handlers yet, including `nuxt` variants.
  it.fails('serves the proxy handler', async () => {
    const res = await fetch(url('/_scripts/p/not-a-real-alias/api/event'))
    expect(res.status).toBe(403)
  })
})
