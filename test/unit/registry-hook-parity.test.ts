import type { Nuxt } from '@nuxt/schema'
import type { RegistryScript } from '../../packages/script/src/runtime/types'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadNuxt } from 'nuxt'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../packages/script/src/logger'
import nuxtScripts, { resolveEnvDefaults } from '../../packages/script/src/module'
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
  serverHandlers: [
    { route: '/_scripts/community-analytics/config', handler: '/vendor/community-analytics/handler' },
  ],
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
    const nuxt = await load([communityScript], {
      communityAnalytics: { trigger: 'onNuxtReady' },
    })

    expect((nuxt.options.runtimeConfig.public.scripts as any).communityAnalytics.site).toBe('4242')
  })

  it('declares envDefaults fields so runtime env vars can override them', async () => {
    const nuxt = await load([communityScript], { communityAnalytics: {} })

    expect((nuxt.options.runtimeConfig.public.scripts as any).communityAnalytics).toEqual({ site: '' })
  })

  it('warns when a required field is missing', async () => {
    await load([communityScript], {
      communityAnalytics: { trigger: 'onNuxtReady' },
    })

    expect(warnings()).toContainEqual(expect.stringContaining('registry.communityAnalytics: missing required field \'site\''))
  })

  it('counts an env var toward required fields', async () => {
    vi.stubEnv('NUXT_PUBLIC_SCRIPTS_COMMUNITY_ANALYTICS_SITE', '4242')
    await load([communityScript], {
      communityAnalytics: { trigger: 'onNuxtReady' },
    })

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

  it('skips a disabled entry whose key Object.prototype also has', async () => {
    const prototypeKeyScript = {
      ...communityScript,
      registryKey: 'toString' as RegistryScript['registryKey'],
      serverHandlers: [
        { route: '/_scripts/to-string/config', handler: '/vendor/handler' },
      ],
    }
    const nuxt = await load([prototypeKeyScript], { toString: false })

    expect(nuxt.options.serverHandlers.map(handler => handler.route)).not.toContain('/_scripts/to-string/config')
    expect(Object.hasOwn(nuxt.options.runtimeConfig.public.scripts as object, 'toString')).toBe(false)
  })

  it('accepts false and zero for required fields', async () => {
    // Validation reads only `schema.entries`. A field without `type: 'optional'` is required.
    const schema = {
      entries: {
        enabled: { type: 'boolean' },
        sampleRate: { type: 'number' },
      },
    } as unknown as RegistryScript['schema']
    const flagsScript = { ...communityScript, schema, envDefaults: undefined }
    await load([flagsScript], {
      communityAnalytics: { enabled: false, sampleRate: 0, trigger: 'onNuxtReady' },
    })

    expect(warnings()).not.toContainEqual(expect.stringContaining('missing required field'))
  })

  it('uses the first entry when hook entries share a new registryKey', async () => {
    const duplicate = {
      ...communityScript,
      serverHandlers: [
        { route: '/_scripts/community-analytics/duplicate', handler: '/vendor/duplicate' },
      ],
    }
    const nuxt = await load([communityScript, duplicate], { communityAnalytics: {} })

    const routes = nuxt.options.serverHandlers.map(handler => handler.route)
    expect(routes).toContain('/_scripts/community-analytics/config')
    expect(routes).not.toContain('/_scripts/community-analytics/duplicate')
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

  it('keeps the core entry when a hook entry reuses its registryKey', async () => {
    const nuxt = await load([dropInFathom], {
      fathomAnalytics: { trigger: 'onNuxtReady' },
    })

    const plugin = nuxt.options.build.templates.find(template => template.filename?.endsWith('nuxt-scripts/plugin.mjs'))
    const contents = await plugin!.getContents!({ nuxt, app: {} as any, options: {} })
    expect(contents).toContain('import { useScriptFathomAnalytics }')
    expect(contents).not.toContain('from \'/vendor/fathom\'')
    // The core schema applies, not the schema of the hook entry.
    expect(warnings()).toContainEqual(expect.stringContaining('registry.fathomAnalytics: missing required field \'site\''))
    expect(warnings()).not.toContainEqual(expect.stringContaining('missing required field \'id\''))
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
