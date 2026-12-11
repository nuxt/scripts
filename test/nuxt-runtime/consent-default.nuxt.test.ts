/**
 * Consent Mode — verifies each script fires its vendor-specific consent call
 * inside `clientInit` BEFORE the vendor init / first tracking call.
 *
 * Runs inside the nuxt (browser-like) environment so `import.meta.client` is true
 * and the module-level `_paq`/`window` initialisation takes the client branch.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

let posthogInitImpl: ((...args: any[]) => any) | undefined

vi.mock('posthog-js', () => ({
  default: {
    init: (...args: any[]) => posthogInitImpl?.(...args),
  },
}))

// Force useRegistryScript to a pass-through so we can call `clientInit` directly
// instead of going through the real beforeInit wrapping (which requires the full
// Nuxt + useScript plumbing).
async function buildMockUseRegistryScript() {
  const { attachGcmConsent } = await import('../../packages/script/src/runtime/registry/_gcm-consent')
  return (key: string, optionsFn: any, userOptions?: any) => {
    const opts = optionsFn(userOptions || {}, { scriptInput: userOptions?.scriptInput })
    const instance: any = { _opts: opts }
    Object.defineProperty(instance, 'proxy', {
      configurable: true,
      get() { return opts.scriptOptions?.use?.() },
    })
    if (opts.gcmConsent)
      attachGcmConsent(instance, opts.gcmConsent, key)
    return instance
  }
}

vi.mock('#nuxt-scripts/utils', async () => ({
  useRegistryScript: await buildMockUseRegistryScript(),
  scriptProxyEndpoint: () => undefined,
}))

vi.mock('../../packages/script/src/runtime/utils', async () => ({
  useRegistryScript: await buildMockUseRegistryScript(),
  scriptProxyEndpoint: () => undefined,
  scriptRuntimeConfig: () => ({}),
  scriptsPrefix: () => '/_scripts',
  requireRegistryEndpoint: () => {},
}))

vi.mock('../../packages/script/src/runtime/composables/useScriptEventPage', () => ({
  useScriptEventPage: vi.fn(),
}))

/** `gtag()` queues the Arguments object; `dataLayer.push([...])` uses a real Array. */
function gtmConsentCommandParts(e: any): [string, string, any?] | null {
  if (e == null || typeof e !== 'object')
    return null
  if (!Array.isArray(e) && !('length' in e && typeof (e as any).length === 'number'))
    return null
  const row = Array.isArray(e)
    ? e
    : Array.from(e as ArrayLike<any>)
  if (row[0] !== 'consent')
    return null
  return [row[0] as string, row[1] as string, row[2]]
}

// Stub the runtime logger so consent debug/warn calls land on plain spies
// (consola's `withTag` returns a new instance, so we keep `withTag` returning self).
vi.mock('../../packages/script/src/runtime/logger', () => {
  const log: any = {
    warn: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
    withTag: () => log,
  }
  return { logger: log }
})

describe('consent defaults — clientInit ordering', () => {
  beforeEach(() => {
    posthogInitImpl = undefined
    delete (window as any).dataLayer
    delete (window as any)._paq
    delete (window as any).mixpanel
    delete (window as any).posthog
    delete (window as any).__posthogInitPromise
  })

  it('gtm: pushes ["consent","default",state] before gtm.start', async () => {
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({
      id: 'GTM-XXXX',
      defaultConsent: { analytics_storage: 'denied', ad_storage: 'denied' },
    })

    result._opts.clientInit()

    const dl = (window as any).dataLayer as any[]
    expect(Array.isArray(dl)).toBe(true)

    const consentIdx = dl.findIndex(e => gtmConsentCommandParts(e)?.[1] === 'default')
    const startIdx = dl.findIndex(e => e && typeof e === 'object' && !Array.isArray(e) && e.event === 'gtm.js')

    expect(consentIdx).toBeGreaterThanOrEqual(0)
    expect(startIdx).toBeGreaterThanOrEqual(0)
    expect(consentIdx).toBeLessThan(startIdx)
    const consentRow = gtmConsentCommandParts(dl[consentIdx])
    expect(consentRow?.[2]).toMatchObject({ analytics_storage: 'denied', ad_storage: 'denied' })
  })

  it('gtm: array form fires multiple ["consent","default",…] entries in input order, all before gtm.js', async () => {
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({
      id: 'GTM-XXXX',
      defaultConsent: [
        {
          analytics_storage: 'denied',
          region: ['ES', 'US-AK'],
          wait_for_update: 500,
        },
        { ad_storage: 'denied' },
      ],
    })

    result._opts.clientInit()

    const dl = (window as any).dataLayer as any[]
    expect(Array.isArray(dl)).toBe(true)

    const consentEntries = dl
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => gtmConsentCommandParts(e)?.[1] === 'default')
    const startIdx = dl.findIndex(e => e && typeof e === 'object' && !Array.isArray(e) && e.event === 'gtm.js')

    expect(consentEntries).toHaveLength(2)
    expect(startIdx).toBeGreaterThanOrEqual(0)
    for (const { i } of consentEntries) expect(i).toBeLessThan(startIdx)
    expect(gtmConsentCommandParts(consentEntries[0].e)?.[2]).toMatchObject({
      analytics_storage: 'denied',
      region: ['ES', 'US-AK'],
      wait_for_update: 500,
    })
    expect(gtmConsentCommandParts(consentEntries[1].e)?.[2]).toMatchObject({ ad_storage: 'denied' })
  })

  it('gtm: single-entry array is observationally equivalent to a bare object', async () => {
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')

    const runWith = (defaultConsent: any) => {
      delete (window as any).dataLayer
      const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX', defaultConsent })
      result._opts.clientInit()
      const dl = (window as any).dataLayer as any[]
      const startIdx = dl.findIndex(e => e && typeof e === 'object' && !Array.isArray(e) && e.event === 'gtm.js')
      // Slice up to (but not including) gtm.js — the entry carries a Date.now() timestamp
      // that differs between calls. Ordering relative to gtm.js is locked by the sibling test.
      return dl.slice(0, startIdx)
        // `gtag()` pushes the Arguments object onto dataLayer, so each run yields distinct exotic
        // objects. Normalize array-like rows to real arrays so `toEqual` compares values only,
        // not Arguments identity or matcher quirks across two separate `clientInit` runs.
        .map(e =>
          e != null && typeof e === 'object' && !Array.isArray(e) && 'length' in e && typeof (e as any).length === 'number'
            ? Array.from(e as ArrayLike<any>)
            : e,
        )
    }

    const fromObject = runWith({ ad_storage: 'denied' })
    const fromArray = runWith([
      { ad_storage: 'denied' },
    ])

    expect(fromArray).toEqual(fromObject)
  })

  it('gtm: empty defaultConsent array is a no-op (no consent default entries)', async () => {
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX', defaultConsent: [] })

    result._opts.clientInit()

    const dl = (window as any).dataLayer as any[]
    const consentEntries = dl.filter(e => gtmConsentCommandParts(e)?.[1] === 'default')
    const startIdx = dl.findIndex(e => e && typeof e === 'object' && !Array.isArray(e) && e.event === 'gtm.js')

    expect(consentEntries).toHaveLength(0)
    expect(startIdx).toBeGreaterThanOrEqual(0)
  })

  it('gtm: defaultConsent via gtag queues Arguments, not a plain Array (gtag.js contract)', async () => {
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({
      id: 'GTM-XXXX',
      defaultConsent: { analytics_storage: 'denied' },
    })

    result._opts.clientInit()

    const dl = (window as any).dataLayer as any[]
    const entry = dl.find(e => gtmConsentCommandParts(e)?.[1] === 'default')
    expect(entry).toBeDefined()
    expect(Array.isArray(entry)).toBe(false)
    const parts = Array.from(entry as ArrayLike<any>)
    expect(parts[0]).toBe('consent')
    expect(parts[1]).toBe('default')
    expect(parts[2]).toMatchObject({ analytics_storage: 'denied' })
  })

  it('matomo: "required" pushes requireConsent before setSiteId', async () => {
    ;(window as any)._paq = []
    const { useScriptMatomoAnalytics } = await import('../../packages/script/src/runtime/registry/matomo-analytics')
    const result: any = useScriptMatomoAnalytics({
      matomoUrl: 'https://m.example.com',
      siteId: 1,
      defaultConsent: 'required',
    })

    result._opts.clientInit()

    const calls = (window as any)._paq as any[]
    const findIdx = (cmd: string) => calls.findIndex(c => Array.isArray(c) && c[0] === cmd)

    expect(findIdx('requireConsent')).toBeGreaterThanOrEqual(0)
    expect(findIdx('setSiteId')).toBeGreaterThan(findIdx('requireConsent'))
  })

  it('matomo: "given" queues requireConsent then setConsentGiven, both before setSiteId', async () => {
    ;(window as any)._paq = []
    const { useScriptMatomoAnalytics } = await import('../../packages/script/src/runtime/registry/matomo-analytics')
    const result: any = useScriptMatomoAnalytics({
      matomoUrl: 'https://m.example.com',
      siteId: 1,
      defaultConsent: 'given',
    })

    result._opts.clientInit()

    const calls = (window as any)._paq as any[]
    const findIdx = (cmd: string) => calls.findIndex(c => Array.isArray(c) && c[0] === cmd)

    expect(findIdx('requireConsent')).toBeLessThan(findIdx('setConsentGiven'))
    expect(findIdx('setConsentGiven')).toBeLessThan(findIdx('setSiteId'))
  })

  it('mixpanel: opt-out sets opt_out_tracking_by_default on init config', async () => {
    const { useScriptMixpanelAnalytics } = await import('../../packages/script/src/runtime/registry/mixpanel-analytics')

    const initSpy = vi.fn()
    const mp: any = []
    mp.__SV = 1.2
    mp._i = []
    mp.init = initSpy
    ;(window as any).mixpanel = mp

    const result: any = useScriptMixpanelAnalytics({
      token: 'tok_xyz',
      defaultConsent: 'opt-out',
    })
    result._opts.clientInit()

    expect(initSpy).toHaveBeenCalledTimes(1)
    const [token, config] = initSpy.mock.calls[0] as any[]
    expect(token).toBe('tok_xyz')
    expect(config).toMatchObject({ opt_out_tracking_by_default: true })
  })

  it('mixpanel: opt-in does not set opt_out_tracking_by_default', async () => {
    const { useScriptMixpanelAnalytics } = await import('../../packages/script/src/runtime/registry/mixpanel-analytics')

    const initSpy = vi.fn()
    const mp: any = []
    mp.__SV = 1.2
    mp._i = []
    mp.init = initSpy
    ;(window as any).mixpanel = mp

    const result: any = useScriptMixpanelAnalytics({
      token: 'tok_xyz',
      defaultConsent: 'opt-in',
    })
    result._opts.clientInit()

    expect(initSpy).toHaveBeenCalled()
    const cfg = initSpy.mock.calls[0]?.[1]
    expect(cfg?.opt_out_tracking_by_default).toBeUndefined()
  })

  // PostHog init is driven by the dynamic `import('posthog-js')` chain which doesn't
  // reliably resolve inside happy-dom's module-mocked environment. We verify the
  // behaviour end-to-end in the playground instead; unit coverage for posthog
  // stays on the per-script consent object below.

  it('ga: array form fires multiple gtag("consent","default",…) calls before gtag("js",…)', async () => {
    const { useScriptGoogleAnalytics } = await import('../../packages/script/src/runtime/registry/google-analytics')
    const result: any = useScriptGoogleAnalytics({
      id: 'G-XXXXXXXX',
      defaultConsent: [
        {
          analytics_storage: 'denied',
          region: ['ES', 'US-AK'],
          wait_for_update: 500,
        },
        { ad_storage: 'denied' },
      ],
    })

    result._opts.clientInit()

    // gtag pushes its `arguments` object onto window.dataLayer.
    // Convert each pushed `arguments` to a real array for inspection.
    const dl = ((window as any).dataLayer as any[]).map(e => Array.from(e))

    const consentEntries = dl
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e[0] === 'consent' && e[1] === 'default')
    const jsIdx = dl.findIndex(e => e[0] === 'js')

    expect(consentEntries).toHaveLength(2)
    expect(jsIdx).toBeGreaterThanOrEqual(0)
    for (const { i } of consentEntries) expect(i).toBeLessThan(jsIdx)
    expect(consentEntries[0].e[2]).toMatchObject({
      analytics_storage: 'denied',
      region: ['ES', 'US-AK'],
      wait_for_update: 500,
    })
    expect(consentEntries[1].e[2]).toMatchObject({ ad_storage: 'denied' })
  })

  it('ga: single-entry array is observationally equivalent to a bare object', async () => {
    const { useScriptGoogleAnalytics } = await import('../../packages/script/src/runtime/registry/google-analytics')

    const runWith = (defaultConsent: any) => {
      delete (window as any).dataLayer
      delete (window as any).gtag
      const result: any = useScriptGoogleAnalytics({ id: 'G-XXXXXXXX', defaultConsent })
      result._opts.clientInit()
      const dl = ((window as any).dataLayer as any[]).map(e => Array.from(e))
      const jsIdx = dl.findIndex(e => e[0] === 'js')
      // Slice up to (but not including) gtag('js', new Date()) — the Date differs between
      // calls. Ordering relative to gtag('js', …) is locked by the sibling test.
      return dl.slice(0, jsIdx)
    }

    const fromObject = runWith({ ad_storage: 'denied' })
    const fromArray = runWith([
      { ad_storage: 'denied' },
    ])

    expect(fromArray).toEqual(fromObject)
  })

  it('ga: empty defaultConsent array is a no-op (no consent default calls)', async () => {
    const { useScriptGoogleAnalytics } = await import('../../packages/script/src/runtime/registry/google-analytics')
    const result: any = useScriptGoogleAnalytics({ id: 'G-XXXXXXXX', defaultConsent: [] })

    result._opts.clientInit()

    const dl = ((window as any).dataLayer as any[]).map(e => Array.from(e))
    const consentEntries = dl.filter(e => e[0] === 'consent' && e[1] === 'default')
    const jsIdx = dl.findIndex(e => e[0] === 'js')

    expect(consentEntries).toHaveLength(0)
    expect(jsIdx).toBeGreaterThanOrEqual(0) // gtag('js', …) still fires
  })
})

describe('per-script consent object', () => {
  it('matomo: consent.give() pushes setConsentGiven AFTER requireConsent from clientInit', async () => {
    const { useScriptMatomoAnalytics } = await import('../../packages/script/src/runtime/registry/matomo-analytics')
    const result: any = useScriptMatomoAnalytics({
      cloudId: 'example.matomo.cloud',
      siteId: 1,
      defaultConsent: 'required',
    })

    result._opts.clientInit()
    expect(result.consent).toBeDefined()

    result.consent.give()
    result.consent.forget()

    const paq = (window as any)._paq as any[]
    // requireConsent must land before any give/forget
    const requireIdx = paq.findIndex(e => Array.isArray(e) && e[0] === 'requireConsent')
    const giveIdx = paq.findIndex(e => Array.isArray(e) && e[0] === 'setConsentGiven')
    const forgetIdx = paq.findIndex(e => Array.isArray(e) && e[0] === 'forgetConsentGiven')
    expect(requireIdx).toBeGreaterThanOrEqual(0)
    expect(giveIdx).toBeGreaterThan(requireIdx)
    expect(forgetIdx).toBeGreaterThan(giveIdx)
  })

  it('matomo: without defaultConsent, clientInit does not push requireConsent', async () => {
    ;(window as any)._paq = []
    const { useScriptMatomoAnalytics } = await import('../../packages/script/src/runtime/registry/matomo-analytics')
    const result: any = useScriptMatomoAnalytics({
      cloudId: 'example.matomo.cloud',
      siteId: 1,
    })
    result._opts.clientInit()
    const paq = (window as any)._paq as any[]
    const hasRequire = paq.some(e => Array.isArray(e) && e[0] === 'requireConsent')
    expect(hasRequire).toBe(false)
  })

  it('ga: consent.update() pushes gtag consent update via dataLayer', async () => {
    ;(window as any).dataLayer = []
    const { useScriptGoogleAnalytics } = await import('../../packages/script/src/runtime/registry/google-analytics')
    const result: any = useScriptGoogleAnalytics({ id: 'G-XXXX' })
    result._opts.clientInit()
    result.consent.update({ ad_storage: 'granted' })
    const dl = (window as any).dataLayer as any[]
    const updateArgs = dl.find(e => e[0] === 'consent' && e[1] === 'update')
    expect(updateArgs?.[2]).toEqual({ ad_storage: 'granted' })
  })

  it('gtm: consent.update() queues Arguments(consent, update, state) to dataLayer', async () => {
    ;(window as any).dataLayer = []
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX' })
    result._opts.clientInit()
    result.consent.update({ analytics_storage: 'granted' })
    const dl = (window as any).dataLayer as any[]
    const entry = dl.find(e => gtmConsentCommandParts(e)?.[1] === 'update')
    expect(entry).toBeDefined()
    expect(Array.isArray(entry)).toBe(false)
    expect(gtmConsentCommandParts(entry)).toEqual([
      'consent',
      'update',
      { analytics_storage: 'granted' },
    ])
  })

  it('gtm: consent.default() queues Arguments(consent, default, state) to dataLayer', async () => {
    ;(window as any).dataLayer = []
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX' })
    result._opts.clientInit()
    result.consent.default({ analytics_storage: 'denied' })
    const dl = (window as any).dataLayer as any[]
    const entry = dl.find(e => gtmConsentCommandParts(e)?.[1] === 'default')
    expect(entry).toBeDefined()
    expect(Array.isArray(entry)).toBe(false)
    expect(gtmConsentCommandParts(entry)).toEqual([
      'consent',
      'default',
      { analytics_storage: 'denied' },
    ])
  })

  it('ga: consent.default() pushes gtag consent default via dataLayer', async () => {
    ;(window as any).dataLayer = []
    const { useScriptGoogleAnalytics } = await import('../../packages/script/src/runtime/registry/google-analytics')
    const result: any = useScriptGoogleAnalytics({ id: 'G-XXXX' })
    result._opts.clientInit()
    result.consent.default({ ad_storage: 'denied' })
    const dl = (window as any).dataLayer as any[]
    const defaultArgs = dl.find(e => e[0] === 'consent' && e[1] === 'default' && e[2]?.ad_storage)
    expect(defaultArgs?.[2]).toEqual({ ad_storage: 'denied' })
  })

  it('gtm: validateConsentState warns on unknown GCMv2 keys in consent.default()', async () => {
    ;(window as any).dataLayer = []
    const { logger } = await import('../../packages/script/src/runtime/logger') as any
    logger.warn.mockClear()
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX' })
    result._opts.clientInit()
    result.consent.default({ analytics_storages: 'denied' } as any)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('analytics_storages'))
  })

  it('gtm: validateConsentState warns on unknown GCMv2 keys in consent.update()', async () => {
    ;(window as any).dataLayer = []
    const { logger } = await import('../../packages/script/src/runtime/logger') as any
    logger.warn.mockClear()
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({
      id: 'GTM-XXXX',
      defaultConsent: { analytics_storage: 'denied' },
    })
    result._opts.clientInit()
    result.consent.update({ ad_storag: 'granted' } as any)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('ad_storag'))
  })

  it('gtm: validateConsentState warns on bad consent values (e.g. "allow") in consent.update()', async () => {
    ;(window as any).dataLayer = []
    const { logger } = await import('../../packages/script/src/runtime/logger') as any
    logger.warn.mockClear()
    const { useScriptGoogleTagManager } = await import('../../packages/script/src/runtime/registry/google-tag-manager')
    const result: any = useScriptGoogleTagManager({ id: 'GTM-XXXX' })
    result._opts.clientInit()
    result.consent.update({ ad_storage: 'allow' } as any)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('ad_storage'))
  })

  it('meta: consent.grant()/revoke() before load keep only the latest consent at the head of the queue', async () => {
    const { useScriptMetaPixel } = await import('../../packages/script/src/runtime/registry/meta-pixel')
    const result: any = useScriptMetaPixel({ id: '123' })
    result._opts.clientInit()
    result.consent.grant()
    result.consent.revoke()
    expect((window as any).fbq.queue).toEqual([
      ['consent', 'revoke'],
      ['init', '123'],
      ['track', 'PageView'],
    ])
  })

  it('meta: consent.grant() before load replaces defaultConsent \'denied\' instead of queueing behind it', async () => {
    const { useScriptMetaPixel } = await import('../../packages/script/src/runtime/registry/meta-pixel')
    const result: any = useScriptMetaPixel({ id: '123', defaultConsent: 'denied' })
    result._opts.clientInit()
    ;(window as any).fbq('track', 'Lead')
    result.consent.grant()
    expect((window as any).fbq.queue).toEqual([
      ['consent', 'grant'],
      ['init', '123'],
      ['track', 'PageView'],
      ['track', 'Lead'],
    ])
  })

  it('meta: trackPageView: false skips the automatic PageView', async () => {
    const { useScriptMetaPixel } = await import('../../packages/script/src/runtime/registry/meta-pixel')
    const result: any = useScriptMetaPixel({ id: '123', trackPageView: false })
    result._opts.clientInit()
    expect((window as any).fbq.queue).toEqual([
      ['init', '123'],
    ])
  })

  it('meta: consent calls go straight to fbevents once it has loaded', async () => {
    const { useScriptMetaPixel } = await import('../../packages/script/src/runtime/registry/meta-pixel')
    const result: any = useScriptMetaPixel({ id: '123', defaultConsent: 'denied' })
    result._opts.clientInit()
    const callMethod = vi.fn()
    ;(window as any).fbq.callMethod = callMethod
    result.consent.grant()
    expect(callMethod).toHaveBeenCalledWith('consent', 'grant')
    expect((window as any).fbq.queue[0]).toEqual(['consent', 'revoke'])
  })

  it('tiktok: consent.grant()/revoke()/hold() queue ttq consent actions', async () => {
    const { useScriptTikTokPixel } = await import('../../packages/script/src/runtime/registry/tiktok-pixel')
    const result: any = useScriptTikTokPixel({ id: 'CA123' })
    result._opts.clientInit()
    // TikTok's array protocol: window.ttq is the queue itself. Clear the
    // clientInit entries (page view + scaffolding) before asserting.
    ;(window as any).ttq.length = 0
    result.consent.grant()
    result.consent.revoke()
    result.consent.hold()
    const queue = (window as any).ttq as any[]
    expect(queue.map(e => e[0])).toEqual(['grantConsent', 'revokeConsent', 'holdConsent'])
  })

  it('bing: consent.update() pushes consent update onto uetq', async () => {
    ;(window as any).uetq = []
    const { useScriptBingUet } = await import('../../packages/script/src/runtime/registry/bing-uet')
    const result: any = useScriptBingUet({ id: '123' })
    result._opts.clientInit()
    result.consent.update({ ad_storage: 'granted' })
    // Before bat.js loads, window.uetq is a raw array; Array.push spreads the
    // 3 args as separate entries. The real UET queue drains them as a triple.
    const uetq = (window as any).uetq as any[]
    expect(uetq).toEqual([
      'consent',
      'update',
      { ad_storage: 'granted' },
    ])
  })

  it('clarity: consent.set(bool) calls clarity consent with the value', async () => {
    const calls: any[] = []
    const clarityFn = (...args: any[]) => {
      calls.push(args)
    }
    clarityFn.q = []
    ;(window as any).clarity = clarityFn
    const { useScriptClarity } = await import('../../packages/script/src/runtime/registry/clarity')
    const result: any = useScriptClarity({ id: 'p-123' })
    result._opts.clientInit()
    result.consent.set(true)
    expect(calls).toContainEqual(['consent', true])
  })

  it('mixpanel: consent.optIn/optOut call opt_in_tracking/opt_out_tracking', async () => {
    const optIn = vi.fn()
    const optOut = vi.fn()
    ;(window as any).mixpanel = {
      opt_in_tracking: optIn,
      opt_out_tracking: optOut,
      __SV: 1.2,
      _i: [],
      init: vi.fn(),
    }
    const { useScriptMixpanelAnalytics } = await import('../../packages/script/src/runtime/registry/mixpanel-analytics')
    const result: any = useScriptMixpanelAnalytics({ token: 'tok' })
    result._opts.clientInit()
    result.consent.optIn()
    result.consent.optOut()
    expect(optIn).toHaveBeenCalledOnce()
    expect(optOut).toHaveBeenCalledOnce()
  })

  it('posthog: consent.optIn/optOut route to posthog opt_in_capturing/opt_out_capturing', async () => {
    const optIn = vi.fn()
    const optOut = vi.fn()
    ;(window as any).posthog = { opt_in_capturing: optIn, opt_out_capturing: optOut } as any
    const { useScriptPostHog } = await import('../../packages/script/src/runtime/registry/posthog')
    const result: any = useScriptPostHog({ apiKey: 'phc_xxx' })
    // NOTE: posthog's clientInit is async and tied to dynamic import; we only
    // care that the consent factory forwards correctly to the proxy here.
    result.consent.optIn()
    result.consent.optOut()
    expect(optIn).toHaveBeenCalledOnce()
    expect(optOut).toHaveBeenCalledOnce()
  })

  it('posthog: does not initialize after its source-less loader is aborted', async () => {
    const init = vi.fn(() => ({
      capture: vi.fn(),
    }))
    posthogInitImpl = init
    const { useScriptPostHog } = await import('../../packages/script/src/runtime/registry/posthog')
    const result: any = useScriptPostHog({ apiKey: 'phc_xxx' })
    const controller = new AbortController()
    const reason = new Error('consumer removed')
    controller.abort(reason)

    await expect(result._opts.clientInit({ signal: controller.signal })).rejects.toBe(reason)
    expect(init).not.toHaveBeenCalled()
  })
})
