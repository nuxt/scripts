import { createResolver } from '@nuxt/kit'
import { $fetch, createPage, url } from '@nuxt/test-utils/e2e'
import { parseURL } from 'ufo'
import { describe, expect, it } from 'vitest'
import { setupFixture } from '../utils/setup-fixture'

const { resolve } = createResolver(import.meta.url)

describe('basic', async () => {
  await setupFixture({
    rootDir: resolve('../fixtures/extend-registry'),
    // Set at runtime only: the build never sees this value.
    env: { NUXT_PUBLIC_SCRIPTS_MY_COMMUNITY_SCRIPT_SITE_ID: '7272' },
  })
  it('extended registry script loads and executes function', { timeout: 30000 }, async () => {
    const page = await createPage()
    const logs: { text: string, location: string }[] = []
    // visit and collect all logs, we need to do a snapshot on them
    page.addListener('console', (msg) => {
      logs.push({
        text: msg.text(),
        location: `${parseURL(msg.location().url).pathname}:${msg.location().lineNumber}`,
      })
    })
    await page.goto(url('/'))
    await page.waitForTimeout(5000)
    expect(logs.filter(log => !log.location.startsWith('/_nuxt') && !log.location.startsWith('/:0'))).toMatchInlineSnapshot(`
      [
        {
          "location": "/myScript.js:1",
          "text": "Script -- Loading",
        },
        {
          "location": "/myScript.js:5",
          "text": "Script -- Loaded",
        },
        {
          "location": "/myScript.js:3",
          "text": "Script -- Executed -- test",
        },
      ]
    `)
  })

  it('hook entry server handler reads its env var from runtime config', async () => {
    const response = await $fetch<{ siteId: number | null }>('/_scripts/my-community-script/config')
    // Nitro 2 parses numeric env values to numbers; Nitro 3 keeps them as strings.
    expect(String(response.siteId)).toBe('7272')
  })
})
