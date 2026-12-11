import type { Nuxt } from '@nuxt/schema'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadNuxt } from 'nuxt'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../packages/script/src/logger'
import nuxtScripts from '../../packages/script/src/module'

const { getNitroVersion } = vi.hoisted(() => ({
  getNitroVersion: vi.fn(),
}))

vi.mock('../../packages/script/node_modules/@nuxt/kit', async (importOriginal) => {
  const kit = await importOriginal<typeof import('@nuxt/kit')>()
  getNitroVersion.mockImplementation(kit.getNitroVersion)
  return { ...kit, getNitroVersion }
})

const kServerApi = Symbol.for('nuxt.serverApi')

describe('module setup without Nitro', () => {
  let rootDir: string
  let nuxt: Nuxt | undefined

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-no-nitro-'))
  })

  afterEach(async () => {
    await nuxt?.close()
    nuxt = undefined
    await rm(rootDir, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  it.each([
    [
      'a server builder without Nitro',
      {
        server: { builder: 'vite' },
      },
      undefined,
      '`@nuxt/vite-server`',
    ],
    [
      'a Nitro server builder whose Nitro version is unknown',
      {},
      () => undefined,
      '`@nuxt/nitro-server`',
    ],
  ])('completes on %s', async (_, config, nitroVersion, builderName) => {
    if (nitroVersion)
      getNitroVersion.mockImplementationOnce(nitroVersion)
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})

    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        ...config,
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
        scripts: {
          registry: {
            blueskyEmbed: {},
            plausibleAnalytics: { domain: 'example.com', proxy: true },
            xEmbed: {},
          },
        },
      },
    })

    expect(nuxt.options.nitro.virtual?.['#nuxt-scripts/nitro']).toBeUndefined()
    expect(nuxt.options.nitro.storage?.['nuxt-scripts-cache']).toBeUndefined()
    expect(Object.values(nuxt.options.nitro.alias || {})).not.toContainEqual(expect.stringContaining('lru-cache-driver'))
    expect(nuxt.options.nitro.replace?.__NUXT_SCRIPTS_DEBUG__).toBeUndefined()
    expect(nuxt.options.build.templates.map(template => template.filename)).not.toContain('types/nuxt-scripts-nitro.d.ts')

    const handlers = nuxt.options.serverHandlers.filter(handler => handler.route?.startsWith('/_scripts/'))
    expect(handlers.map(handler => handler.route)).toContain('/_scripts/p/**')
    expect(handlers.map(handler => handler.route)).not.toContainEqual(expect.stringContaining('/embed/'))
    expect(handlers.map(handler => (handler as any)[kServerApi])).toEqual(handlers.map(() => 'nuxt'))
    expect((nuxt.options.runtimeConfig.public['nuxt-scripts'] as any).endpoints).toEqual({ blueskyEmbed: false, xEmbed: false })

    const warnings = warn.mock.calls.map(([message]) => String(message)).filter(message => message.includes('need Nitro'))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('`blueskyEmbed`, `xEmbed`')
    expect(warnings[0]).toContain(builderName)
  })

  it('resolves the network dispatcher alias ahead of `#nuxt-scripts`', async () => {
    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        server: { builder: 'vite' },
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
      },
    })

    const id = '#nuxt-scripts/network-dispatcher'
    const match = Object.entries(nuxt.options.alias).find(([find]) => id === find || id.startsWith(`${find}/`))
    expect(match?.[1]).toMatch(/network-dispatcher\.node/)
  })

  it('registers the Vercel Analytics dev sink as a portable handler', async () => {
    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        dev: true,
        server: { builder: 'vite' },
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
        scripts: {
          registry: { vercelAnalytics: {} },
        },
      },
    })

    const sink = nuxt.options.serverHandlers.find(handler => handler.route === '/_vercel/insights/**')
    expect(sink && (sink as any)[kServerApi]).toBe('nuxt')
  })

  it.each([
    [
      'a server builder without Nitro',
      {
        server: { builder: 'vite' },
      },
      false,
    ],
    ['a Nitro server builder', {}, true],
  ])('registers the bundled script dev handler only with Nitro (%s)', async (_, config, registered) => {
    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        ...config,
        dev: true,
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
      },
    })

    expect(nuxt.options.devServerHandlers.some(handler => handler.route === '/_scripts/assets')).toBe(registered)
    expect(!!nuxt.options.routeRules?.['/_scripts/assets/**']).toBe(registered)
  })
})
