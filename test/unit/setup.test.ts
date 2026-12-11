import type { NuxtConfigScriptRegistry } from '../../packages/script/src/runtime/types'
import { describe, expect, it } from 'vitest'
import { applyAutoInject, findMissingRequiredFields, resolveConfiguredProxyDomains } from '../../packages/script/src/module'

describe('applyAutoInject', () => {
  const posthogAutoInject = {
    configField: 'apiHost',
    computeValue: (proxyPrefix: string, config: Record<string, any>) => {
      const region = config.region || 'us'
      const host = region === 'eu'
        ? 'eu.i.posthog.com'
        : 'us.i.posthog.com'
      return `${proxyPrefix}/${host}`
    },
  }

  function makeRegistry(key: string, entry: any): NuxtConfigScriptRegistry {
    return { [key]: entry } as any
  }

  function makeRuntimeConfig(key?: string, value?: any) {
    const config: Record<string, any> = {
      public: { scripts: {} },
    }
    if (key && value !== undefined)
      config.public.scripts[key] = value
    return config
  }

  it('leaves collection direct until the integration opts in', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBeUndefined()
  })

  it('uses an explicit integration opt-in in public runtime config', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
    ])
    const runtimeConfig = makeRuntimeConfig('posthog', {
      apiKey: 'pk_123',
      scriptOptions: { proxy: true },
    })
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBe('/_proxy/us.i.posthog.com')
  })

  it('respects a runtime opt-out when the registry opts in', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig('posthog', { proxy: false })
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBeUndefined()
  })

  it('sets configField on the input object', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    const entry = (registry as any).posthog
    expect(entry[0].apiHost).toBe('/_proxy/us.i.posthog.com')
  })

  it('uses EU region from config', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123', region: 'eu' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBe('/_proxy/eu.i.posthog.com')
  })

  it('skips when entry does not exist', () => {
    const registry = makeRegistry('other', [{}])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog).toBeUndefined()
  })

  it('skips when configField already has a value', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123', apiHost: 'https://custom.host' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBe('https://custom.host')
  })

  it('skips when input has proxy: false', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123', proxy: false },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBeUndefined()
  })

  it('skips when scriptOptions has proxy: false', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: false },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBeUndefined()
  })

  it('propagates to runtimeConfig when it is a separate object', () => {
    const rtEntry = { apiKey: 'pk_123' }
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig('posthog', rtEntry)
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect(rtEntry.apiHost).toBe('/_proxy/us.i.posthog.com')
  })

  it('reads region from runtimeConfig entry (env var resolved values)', () => {
    const rtEntry = { apiKey: 'pk_123', region: 'eu' }
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig('posthog', rtEntry)
    applyAutoInject(registry, runtimeConfig, '/_proxy', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBe('/_proxy/eu.i.posthog.com')
  })

  it('uses custom proxyPrefix', () => {
    const registry = makeRegistry('posthog', [
      { apiKey: 'pk_123' },
      { proxy: true },
    ])
    const runtimeConfig = makeRuntimeConfig()
    applyAutoInject(registry, runtimeConfig, '/_analytics', 'posthog', posthogAutoInject)
    expect((registry as any).posthog[0].apiHost).toBe('/_analytics/us.i.posthog.com')
  })
})

describe('resolveConfiguredProxyDomains', () => {
  const umamiProxyConfig = {
    autoInject: {
      configField: 'hostUrl',
      computeValue: (proxyPrefix: string) => `${proxyPrefix}/cloud.umami.is`,
    },
  }

  it('includes the hostname from a custom scriptInput src', () => {
    expect(resolveConfiguredProxyDomains({
      scriptInput: {
        src: 'https://analytics.example.com/script.js',
      },
    }, umamiProxyConfig)).toEqual(['analytics.example.com'])
  })

  it('includes the hostname from an explicit endpoint field', () => {
    expect(resolveConfiguredProxyDomains({
      hostUrl: 'https://analytics.example.com',
    }, umamiProxyConfig)).toEqual(['analytics.example.com'])
  })

  it('ignores relative proxy paths injected by the module', () => {
    expect(resolveConfiguredProxyDomains({
      hostUrl: '/_scripts/p/cloud.umami.is',
    }, umamiProxyConfig)).toEqual([])
  })

  it('ignores configured domains that do not use HTTP', () => {
    expect(resolveConfiguredProxyDomains({
      hostUrl: 'ftp://analytics.example.com/events',
      scriptInput: { src: 'javascript://scripts.example.com/payload' },
    }, umamiProxyConfig)).toEqual([])
  })

  it('ignores configured local network targets', () => {
    expect(resolveConfiguredProxyDomains({
      hostUrl: 'http://127.0.0.1:3000/events',
      scriptInput: { src: 'http://metadata.local/latest' },
    }, umamiProxyConfig)).toEqual([])
  })

  it('deduplicates equivalent domains', () => {
    expect(resolveConfiguredProxyDomains({
      hostUrl: 'https://analytics.example.com',
      scriptInput: {
        src: 'https://analytics.example.com/script.js',
      },
    }, umamiProxyConfig)).toEqual(['analytics.example.com'])
  })

  it('includes additional registry-declared config domain fields', () => {
    expect(resolveConfiguredProxyDomains({
      trackerUrl: 'https://analytics.example.com/matomo.php',
      matomoUrl: 'https://analytics.example.com',
    }, {
      configDomainFields: ['matomoUrl', 'trackerUrl'],
    })).toEqual(['analytics.example.com'])
  })

  it('handles multiple custom hosts across script and endpoint fields', () => {
    expect(resolveConfiguredProxyDomains({
      scriptUrl: 'https://cdn.analytics.example.com/databuddy.js',
      apiUrl: 'https://events.analytics.example.com',
    }, {
      autoInject: {
        configField: 'apiUrl',
        computeValue: (proxyPrefix: string) => `${proxyPrefix}/basket.databuddy.cc`,
      },
      configDomainFields: ['scriptUrl'],
    })).toEqual(['cdn.analytics.example.com', 'events.analytics.example.com'])
  })
})

describe('findMissingRequiredFields', () => {
  it('flags fields missing from both raw input and merged runtimeConfig', () => {
    expect(findMissingRequiredFields(['id'], {}, undefined)).toEqual(['id'])
  })

  it('treats fields satisfied via raw input as present', () => {
    expect(findMissingRequiredFields(['id'], { id: 'G-123' }, undefined)).toEqual([])
  })

  it('treats fields supplied only via merged runtimeConfig.public.scripts as present', () => {
    // Reproduces #761: id arrives via NUXT_PUBLIC_SCRIPTS_* / runtimeConfig and is
    // merged into runtimeConfig.public.scripts before validation runs.
    expect(findMissingRequiredFields(['id'], {}, { id: 'G-123' })).toEqual([])
  })

  it('ignores `scriptOptions` carried on the merged entry', () => {
    expect(findMissingRequiredFields(['id'], {}, {
      scriptOptions: { bundle: true },
    })).toEqual(['id'])
  })

  it('returns only the still-missing subset', () => {
    expect(findMissingRequiredFields(['id', 'apiKey'], {}, { id: 'G-123' })).toEqual(['apiKey'])
  })
})
