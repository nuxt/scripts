import type { Nuxt } from '@nuxt/schema'
import type { RegistryScript } from '../../packages/script/src/runtime/types'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadNuxt } from 'nuxt'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../packages/script/src/logger'
import nuxtScripts, { replaceRegistryScriptsByKey, resolveEnvDefaults } from '../../packages/script/src/module'
import { ClarityOptions, FathomAnalyticsOptions } from '../../packages/script/src/runtime/registry/schemas'

// A vendor module registers this entry through the `scripts:registry` hook.
// `registryKey` is typed as a core key, so a new key needs a cast.
// The entries reuse core valibot schemas: `site` and `id` are required fields.
const communityScript: RegistryScript = {
  registryKey: 'communityAnalytics' as RegistryScript['registryKey'],
  label: 'Community Analytics',
  category: 'analytics',
  import: { name: 'useScriptCommunityAnalytics', from: '/vendor/community-analytics' },
  schema: FathomAnalyticsOptions,
  envDefaults: { site: '' },
  serverHandlers: [{ route: '/_scripts/community-analytics/config', handler: '/vendor/community-analytics/handler' }],
}

const dropInFathom: RegistryScript = {
  registryKey: 'fathomAnalytics',
  label: 'Fathom Analytics (vendor)',
  category: 'analytics',
  import: { name: 'useScriptFathomAnalytics', from: '/vendor/fathom' },
  schema: ClarityOptions,
}

describe('scripts:registry hook entries', () => {
  let rootDir: string
  let nuxt: Nuxt | undefined
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-hook-parity-'))
    warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
  })

  afterEach(async () => {
    await nuxt?.close()
    nuxt = undefined
    await rm(rootDir, { recursive: true, force: true })
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  async function load(entries: RegistryScript[], registry: Record<string, any>) {
    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
        hooks: {
          'scripts:registry': (scripts: RegistryScript[]) => {
            scripts.push(...entries.map(entry => ({ ...entry })))
          },
        } as any,
        scripts: { registry },
      },
    })
    return nuxt
  }

  const warnings = () => warn.mock.calls.map(([message]) => String(message))

  it('resolves envDefaults into public runtime config', async () => {
    vi.stubEnv('NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE', '4242')
    const nuxt = await load([communityScript], { communityAnalytics: { trigger: 'onNuxtReady' } })

    expect((nuxt.options.runtimeConfig.public.scripts as any).communityAnalytics.site).toBe('4242')
  })

  it('declares envDefaults fields so runtime env vars can override them', async () => {
    const nuxt = await load([communityScript], { communityAnalytics: {} })

    expect((nuxt.options.runtimeConfig.public.scripts as any).communityAnalytics).toEqual({ site: '' })
  })

  it('warns when a required field is missing', async () => {
    await load([communityScript], { communityAnalytics: { trigger: 'onNuxtReady' } })

    expect(warnings()).toContainEqual(expect.stringContaining('registry.communityAnalytics: missing required field \'site\''))
  })

  it('counts an env var toward required fields', async () => {
    vi.stubEnv('NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE', '4242')
    await load([communityScript], { communityAnalytics: { trigger: 'onNuxtReady' } })

    expect(warnings()).not.toContainEqual(expect.stringContaining('missing required field'))
  })

  it('registers server handlers and publishes the endpoint', async () => {
    const nuxt = await load([communityScript], { communityAnalytics: {} })

    expect(nuxt.options.serverHandlers.map(handler => handler.route)).toContain('/_scripts/community-analytics/config')
    expect((nuxt.options.runtimeConfig.public['nuxt-scripts'] as any).endpoints.communityAnalytics).toBe(true)
  })

  it('skips server handlers when the entry is not configured', async () => {
    const nuxt = await load([communityScript], {})

    expect(nuxt.options.serverHandlers.map(handler => handler.route)).not.toContain('/_scripts/community-analytics/config')
  })

  it('accepts env vars for hook entries in the env typo check', async () => {
    vi.stubEnv('NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE', '4242')
    await load([communityScript], { communityAnalytics: {} })

    expect(warnings()).not.toContainEqual(expect.stringContaining('[scripts] env var'))
  })

  it('suggests hook entry fields in the env typo check', async () => {
    vi.stubEnv('NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE_ID', '4242')
    await load([communityScript], { communityAnalytics: {} })

    expect(warnings()).toContainEqual(expect.stringContaining('does not match any option on `communityAnalytics`'))
  })

  it('replaces a core entry that has the same registryKey', async () => {
    const nuxt = await load([dropInFathom], { fathomAnalytics: { trigger: 'onNuxtReady' } })

    const plugin = nuxt.options.build.templates.find(template => template.filename?.endsWith('nuxt-scripts/plugin.mjs'))
    const contents = await plugin!.getContents!({ nuxt, app: {} as any, options: {} })
    expect(contents).toContain('from \'/vendor/fathom\'')
    // The replacement schema applies, not the core one.
    expect(warnings()).toContainEqual(expect.stringContaining('registry.fathomAnalytics: missing required field \'id\''))
    expect(warnings()).not.toContainEqual(expect.stringContaining('missing required field \'site\''))
  })
})

describe('scripts:registry core replacements', () => {
  let rootDir: string
  let nuxt: Nuxt | undefined

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-hook-replace-'))
    vi.spyOn(logger, 'warn').mockImplementation(() => {})
  })

  afterEach(async () => {
    await nuxt?.close()
    nuxt = undefined
    await rm(rootDir, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  async function loadWithReplacement(replacement: RegistryScript) {
    nuxt = await loadNuxt({
      cwd: rootDir,
      overrides: {
        _prepare: true,
        compatibilityDate: '2025-07-01',
        modules: [nuxtScripts],
        hooks: {
          'scripts:registry': (scripts: RegistryScript[]) => {
            scripts.push({ ...replacement })
          },
        } as any,
        scripts: { registry: { fathomAnalytics: { trigger: 'onNuxtReady' } } },
      },
    })
    return nuxt
  }

  it('loads a replacement with its own composable name from the plugin', async () => {
    const nuxt = await loadWithReplacement({
      registryKey: 'fathomAnalytics',
      import: { name: 'useScriptVendorFathom', from: '/vendor/fathom' },
    })

    const plugin = nuxt.options.build.templates.find(template => template.filename?.endsWith('nuxt-scripts/plugin.mjs'))
    const contents = await plugin!.getContents!({ nuxt, app: {} as any, options: {} })
    expect(contents).toContain('import { useScriptVendorFathom } from \'/vendor/fathom\'')
    expect(contents).toContain('const fathomAnalytics = useScriptVendorFathom(')
  })

  it('uses the envDefaults of the replacement', async () => {
    const nuxt = await loadWithReplacement({
      registryKey: 'fathomAnalytics',
      import: { name: 'useScriptFathomAnalytics', from: '/vendor/fathom' },
      envDefaults: { site: 'vendor-default' },
    })

    expect((nuxt.options.runtimeConfig.public.scripts as any).fathomAnalytics.site).toBe('vendor-default')
  })
})

describe('resolveEnvDefaults', () => {
  it('reads NUXT_PUBLIC_SCRIPTS_<KEY>_<FIELD> and falls back to the default', () => {
    const env = { NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE_ID: '4242' }
    expect(resolveEnvDefaults('communityAnalytics', { siteId: '', apiHost: 'https://a.example' }, env))
      .toEqual({ siteId: '4242', apiHost: 'https://a.example' })
  })

  it('treats an empty env var as unset', () => {
    expect(resolveEnvDefaults('communityAnalytics', { siteId: 'x' }, { NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE_ID: '' }))
      .toEqual({ siteId: 'x' })
  })
})

describe('replaceRegistryScriptsByKey', () => {
  const key = (k: string) => k as RegistryScript['registryKey']
  const coreA: RegistryScript = { registryKey: key('a'), label: 'core a' }
  const coreB: RegistryScript = { registryKey: key('b'), label: 'core b' }
  const keyless: RegistryScript = { label: 'no key' }

  it('keeps core entries that no hook entry replaces', () => {
    expect(replaceRegistryScriptsByKey([coreA, coreB, keyless], [coreA, coreB])).toEqual([coreA, coreB, keyless])
  })

  it('replaces a core entry with a hook entry that has the same key', () => {
    const vendorA: RegistryScript = { registryKey: key('a'), label: 'vendor a' }
    expect(replaceRegistryScriptsByKey([coreA, coreB, vendorA], [coreA, coreB])).toEqual([coreB, vendorA])
  })

  it('keeps the replacement when a hook inserts it before the core entry', () => {
    const vendorA: RegistryScript = { registryKey: key('a'), label: 'vendor a' }
    expect(replaceRegistryScriptsByKey([vendorA, coreA, coreB], [coreA, coreB])).toEqual([vendorA, coreB])
  })

  it('keeps the last hook entry when hooks add one key twice', () => {
    const first: RegistryScript = { registryKey: key('c'), label: 'first' }
    const second: RegistryScript = { registryKey: key('c'), label: 'second' }
    expect(replaceRegistryScriptsByKey([coreA, first, second], [coreA])).toEqual([coreA, second])
  })

  it('keeps one position when a hook pushes the same entry twice', () => {
    const vendor: RegistryScript = { registryKey: key('d'), label: 'vendor d' }
    expect(replaceRegistryScriptsByKey([coreA, vendor, vendor], [coreA])).toEqual([coreA, vendor])
  })

  it('keeps a core entry that a hook mutates in place', () => {
    const core: RegistryScript = { registryKey: key('a'), label: 'core a' }
    const hooked = [core]
    hooked[0]!.label = 'patched'
    expect(replaceRegistryScriptsByKey(hooked, [core])).toEqual([{ registryKey: 'a', label: 'patched' }])
  })
})
