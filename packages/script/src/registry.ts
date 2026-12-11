import type { ClarityInput } from './runtime/registry/clarity'
import type { GoogleAdsenseInput } from './runtime/registry/google-adsense'
import type { HotjarInput } from './runtime/registry/hotjar'
import type { IntercomInput } from './runtime/registry/intercom'
import type { MixpanelAnalyticsInput } from './runtime/registry/mixpanel-analytics'
import type { NpmInput } from './runtime/registry/npm'
import type { PlausibleAnalyticsInput } from './runtime/registry/plausible-analytics'
import type { RybbitAnalyticsInput } from './runtime/registry/rybbit-analytics'
import type { SegmentInput } from './runtime/registry/segment'
import type { StatableAnalyticsInput } from './runtime/registry/statable-analytics'
import type { ProxyPrivacyInput } from './runtime/server/utils/privacy'
import type { ProxyAutoInject, ProxyCapability, ProxyConfig, RegistryScript, RegistryScriptKey, RegistryScriptServerHandler, ResolvedProxyAutoInject, ScriptCapabilities } from './runtime/types'
import { joinURL, withBase, withQuery } from 'ufo'
import { LOGOS } from './registry-logos.ts'
import {
  AhrefsAnalyticsOptions,
  BingUetOptions,
  BlueskyEmbedOptions,
  CalendlyOptions,
  ClarityOptions,
  CloudflareWebAnalyticsOptions,
  CrispOptions,
  DatabuddyAnalyticsOptions,
  DeskCrewOptions,
  FathomAnalyticsOptions,
  GoogleAdsenseOptions,
  GoogleAnalyticsOptions,
  GoogleMapsOptions,
  GoogleRecaptchaOptions,
  GoogleSignInOptions,
  GoogleTagManagerOptions,
  GravatarOptions,
  HotjarOptions,
  InstagramEmbedOptions,
  IntercomOptions,
  LeafletOptions,
  LinkedInInsightOptions,
  MapLibreOptions,
  MatomoAnalyticsOptions,
  MetaPixelOptions,
  MixpanelAnalyticsOptions,
  NpmOptions,
  PostHogOptions,
  PulseAnalyticsOptions,
  RedditPixelOptions,
  RybbitAnalyticsOptions,
  SegmentOptions,
  SnapTrPixelOptions,
  SpeedCurveOptions,
  StatableAnalyticsOptions,
  StripeOptions,
  TawkToOptions,
  TikTokPixelOptions,
  UmamiAnalyticsOptions,
  UsercentricsOptions,
  VercelAnalyticsOptions,
  XEmbedOptions,
  XPixelOptions,
} from './runtime/registry/schemas.ts'
import { matchDomain } from './runtime/server/utils/match-domain.ts'

export type { ScriptCapabilities } from './runtime/types'

// avoid nuxt/kit dependency here so we can use in docs

// -- Registry metadata types --

export interface RegistryScriptMeta {
  /** Registry key (e.g. 'plausibleAnalytics') */
  key: string
  /** Human-readable label */
  label: string
  /** Category slug */
  category: string
  /** Composable function name, or false for component-only scripts */
  composableName: string | false
  /** What first-party capabilities the script supports */
  capabilities: ScriptCapabilities
  /** Privacy preset applied when proxy is active, null if no proxy */
  privacy: ProxyPrivacyInput | null
}

export interface PrivacyDescription {
  label: string
  description: string
}

// Privacy presets
export const PRIVACY_NONE: ProxyPrivacyInput = {
  ip: false,
  userAgent: false,
  language: false,
  screen: false,
  timezone: false,
  hardware: false,
}
export const PRIVACY_FULL: ProxyPrivacyInput = {
  ip: true,
  userAgent: true,
  language: true,
  screen: true,
  timezone: true,
  hardware: true,
}
export const PRIVACY_HEATMAP: ProxyPrivacyInput = {
  ip: true,
  userAgent: false,
  language: true,
  screen: false,
  timezone: false,
  hardware: true,
}
export const PRIVACY_IP_ONLY: ProxyPrivacyInput = {
  ip: true,
  userAgent: false,
  language: false,
  screen: false,
  timezone: false,
  hardware: false,
}

// -- Privacy descriptions --

export const PRIVACY_DESCRIPTIONS: Record<string, PrivacyDescription> = {
  'ip-only': { label: 'IP Only', description: 'Anonymises IP addresses; other data passes through.' },
  'full': { label: 'Full', description: 'All identifying data is anonymised: IP, user agent, language, screen, timezone, and hardware.' },
  'heatmap': { label: 'Heatmap', description: 'IP, language, and hardware fingerprints anonymised; screen data preserved for heatmap accuracy.' },
  'none': { label: 'None', description: 'No data is anonymised. Sensitive auth headers (cookies, authorization) are still stripped.' },
}

/** Resolve a privacy preset to a human-readable label + description. */
export function getPrivacyDescription(privacy: ProxyPrivacyInput | null | undefined): PrivacyDescription | null {
  if (!privacy)
    return null
  if (privacy === true)
    return PRIVACY_DESCRIPTIONS.full!
  if (privacy.ip && privacy.userAgent && privacy.language && privacy.screen && privacy.timezone && privacy.hardware)
    return PRIVACY_DESCRIPTIONS.full!
  if (privacy.ip && privacy.language && privacy.hardware && !privacy.screen && !privacy.timezone && !privacy.userAgent)
    return PRIVACY_DESCRIPTIONS.heatmap!
  if (privacy.ip && !privacy.userAgent && !privacy.language && !privacy.screen && !privacy.timezone && !privacy.hardware)
    return PRIVACY_DESCRIPTIONS['ip-only']!
  return PRIVACY_DESCRIPTIONS.none!
}

// -- Registry metadata (sync, importable by docs site) --

function m(key: string, label: string, category: string, composableName: string | false, capabilities: ScriptCapabilities, privacy: ProxyPrivacyInput | null = null): RegistryScriptMeta {
  return {
    key,
    label,
    category,
    composableName,
    capabilities,
    privacy,
  }
}

/** Static registry metadata for all scripts. Importable without async resolution. */
export const registryMeta: RegistryScriptMeta[] = [
  // analytics
  m('googleAnalytics', 'Google Analytics', 'analytics', 'useScriptGoogleAnalytics', { proxy: true, partytown: true }, PRIVACY_HEATMAP),
  m('plausibleAnalytics', 'Plausible Analytics', 'analytics', 'useScriptPlausibleAnalytics', { bundle: true, proxy: true, partytown: true }, PRIVACY_IP_ONLY),
  m('cloudflareWebAnalytics', 'Cloudflare Web Analytics', 'analytics', 'useScriptCloudflareWebAnalytics', { bundle: true, partytown: true }),
  m('posthog', 'PostHog', 'analytics', 'useScriptPostHog', { proxy: true }, PRIVACY_IP_ONLY),
  // proxy intentionally off: proxied beacons reach Fathom from the server's IP
  // (datacenter) and Fathom's bot detection ignores X-Forwarded-For, flagging
  // every visitor as a bot. Bundle is supported via neutralize-domain-check —
  // the script is served from the user's origin but beacons still go directly
  // to cdn.usefathom.com so Fathom sees real client IPs. See nuxt/scripts#720.
  m('fathomAnalytics', 'Fathom Analytics', 'analytics', 'useScriptFathomAnalytics', { bundle: true }, null),
  m('matomoAnalytics', 'Matomo Analytics', 'analytics', 'useScriptMatomoAnalytics', { proxy: true, partytown: true }, PRIVACY_IP_ONLY),
  m('rybbitAnalytics', 'Rybbit Analytics', 'analytics', 'useScriptRybbitAnalytics', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  m('databuddyAnalytics', 'Databuddy Analytics', 'analytics', 'useScriptDatabuddyAnalytics', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  m('umamiAnalytics', 'Umami Analytics', 'analytics', 'useScriptUmamiAnalytics', { bundle: true, proxy: true, partytown: true }, PRIVACY_IP_ONLY),
  m('segment', 'Segment', 'analytics', 'useScriptSegment', { bundle: true, partytown: true }, null),
  m('hotjar', 'Hotjar', 'analytics', 'useScriptHotjar', { bundle: true, proxy: true }, PRIVACY_HEATMAP),
  m('clarity', 'Clarity', 'analytics', 'useScriptClarity', { bundle: true, proxy: true, partytown: true }, PRIVACY_HEATMAP),
  m('vercelAnalytics', 'Vercel Analytics', 'analytics', 'useScriptVercelAnalytics', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  m('mixpanelAnalytics', 'Mixpanel', 'analytics', 'useScriptMixpanelAnalytics', { bundle: true, partytown: true }, null),
  m('ahrefsAnalytics', 'Ahrefs Web Analytics', 'analytics', 'useScriptAhrefsAnalytics', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  // No proxy: Pulse derives visitor identity from the connecting IP, so proxied
  // beacons collapse every visitor into one. Same family as Fathom (#720).
  m('pulseAnalytics', 'Pulse Analytics', 'analytics', 'useScriptPulseAnalytics', { bundle: true }, null),
  // No proxy: Statable hashes the connecting IP and user agent into its
  // visitor identity, so proxied beacons would collapse every visitor into
  // one. Same family as Fathom (#720) and Pulse.
  m('statableAnalytics', 'Statable Analytics', 'analytics', 'useScriptStatableAnalytics', { bundle: true }, null),
  // ad
  m('bingUet', 'Bing UET', 'ad', 'useScriptBingUet', { bundle: true, partytown: true }, null),
  m('metaPixel', 'Meta Pixel', 'ad', 'useScriptMetaPixel', { bundle: true, proxy: true, partytown: true }, PRIVACY_FULL),
  m('xPixel', 'X Pixel', 'ad', 'useScriptXPixel', { bundle: true, proxy: true, partytown: true }, PRIVACY_FULL),
  m('tiktokPixel', 'TikTok Pixel', 'ad', 'useScriptTikTokPixel', { partytown: true }, null),
  m('snapchatPixel', 'Snapchat Pixel', 'ad', 'useScriptSnapchatPixel', { bundle: true, proxy: true, partytown: true }, PRIVACY_FULL),
  m('redditPixel', 'Reddit Pixel', 'ad', 'useScriptRedditPixel', { bundle: true, proxy: true, partytown: true }, PRIVACY_FULL),
  m('linkedinInsight', 'LinkedIn Insight Tag', 'ad', 'useScriptLinkedInInsight', { bundle: true, proxy: true, partytown: true }, PRIVACY_FULL),
  m('googleAdsense', 'Google Adsense', 'ad', 'useScriptGoogleAdsense', { bundle: true, proxy: true }, PRIVACY_HEATMAP),
  m('carbonAds', 'Carbon Ads', 'ad', false, { proxy: true }, PRIVACY_IP_ONLY),
  // tag-manager
  m('googleTagManager', 'Google Tag Manager', 'tag-manager', 'useScriptGoogleTagManager', {}, null),
  // payments
  m('stripe', 'Stripe', 'payments', 'useScriptStripe', {}, null),
  m('lemonSqueezy', 'Lemon Squeezy', 'payments', 'useScriptLemonSqueezy', { proxy: true }, PRIVACY_IP_ONLY),
  m('paypal', 'PayPal', 'payments', 'useScriptPayPal', {}, null),
  // video
  m('youtubePlayer', 'YouTube Player', 'video', 'useScriptYouTubePlayer', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  m('vimeoPlayer', 'Vimeo Player', 'video', 'useScriptVimeoPlayer', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  // content
  m('googleMaps', 'Google Maps', 'content', 'useScriptGoogleMaps', {}, null),
  m('leaflet', 'Leaflet', 'content', 'useScriptLeaflet', { bundle: true }, null),
  m('maplibre', 'MapLibre GL JS', 'content', 'useScriptMapLibre', {}, null),
  m('instagramEmbed', 'Instagram Embed', 'content', false, {}, null),
  m('xEmbed', 'X Embed', 'content', false, {}, null),
  m('blueskyEmbed', 'Bluesky Embed', 'content', false, {}, null),
  // support
  m('intercom', 'Intercom', 'support', 'useScriptIntercom', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  m('crisp', 'Crisp', 'support', 'useScriptCrisp', { bundle: true }, null),
  m('deskcrew', 'DeskCrew', 'support', 'useScriptDeskCrew', {}, null),
  m('tawkTo', 'Tawk.to', 'support', 'useScriptTawkTo', {}, null),
  // cdn
  m('npm', 'NPM', 'cdn', 'useScriptNpm', { bundle: true }, null),
  // utility
  m('calendly', 'Calendly', 'utility', 'useScriptCalendly', { bundle: true, proxy: true, partytown: true }, PRIVACY_IP_ONLY),
  m('googleRecaptcha', 'Google reCAPTCHA', 'utility', 'useScriptGoogleRecaptcha', {}, null),
  m('googleSignIn', 'Google Sign-In', 'utility', 'useScriptGoogleSignIn', {}, null),
  m('gravatar', 'Gravatar', 'utility', 'useScriptGravatar', { bundle: true, proxy: true }, PRIVACY_IP_ONLY),
  // Usercentrics is the consent layer itself: must hit the vendor origin so
  // signature/policy lookups succeed. Bundle/proxy are intentionally absent.
  m('usercentrics', 'Usercentrics', 'utility', 'useScriptUsercentrics', {}, null),
  m('speedcurve', 'SpeedCurve LUX', 'analytics', 'useScriptSpeedCurve', {}, null),
]

export const REGISTRY_CATEGORIES = [
  { key: 'analytics', label: 'Analytics' },
  { key: 'ad', label: 'Advertising' },
  { key: 'tag-manager', label: 'Tag Manager' },
  { key: 'video', label: 'Video' },
  { key: 'content', label: 'Content' },
  { key: 'support', label: 'Support' },
  { key: 'cdn', label: 'CDN' },
  { key: 'utility', label: 'Utility' },
  { key: 'payments', label: 'Payments' },
] as const

// -- Helpers --

/** Get the resolved proxy definition, following aliases. */
export function getProxyDef(script: RegistryScript, scriptByKey?: Map<string, RegistryScript>): ProxyCapability | undefined {
  if (!script.proxy)
    return undefined
  if (typeof script.proxy === 'string')
    return scriptByKey?.get(script.proxy)?.proxy as ProxyCapability | undefined
  return script.proxy
}

/** Resolve ProxyAutoInject shorthand into the full { configField, computeValue } form. */
export function resolveAutoInject(ai: ProxyAutoInject): ResolvedProxyAutoInject {
  const computeValue = ai.resolve
    ? ai.resolve
    : ai.target
      ? (proxyPrefix: string) => `${proxyPrefix}/${ai.target}`
      : undefined
  if (!computeValue)
    throw new Error(`ProxyAutoInject for field "${ai.field}" needs either "target" or "resolve"`)
  return { configField: ai.field, computeValue }
}

/** Get the bundle resolve function, if any. */
export function getBundleResolve(script: RegistryScript): ((options?: any) => string | false) | undefined {
  if (!script.bundle || script.bundle === true)
    return undefined
  return script.bundle.resolve
}

/** Get partytown forwards, if any. */
export function getPartytownForwards(script: RegistryScript): string[] | undefined {
  return script.partytown?.forwards
}

/** Derive ScriptCapabilities from the new nested structure. */
export function getCapabilities(script: RegistryScript): ScriptCapabilities {
  return {
    bundle: !!script.bundle,
    proxy: !!script.proxy,
    partytown: !!script.partytown,
  }
}

// -- defineRegistryScript helper --

const UPPER_CASE_RE = /[A-Z]/g

function camelToKebab(str: string): string {
  return str.replace(UPPER_CASE_RE, m => `-${m.toLowerCase()}`)
}

type RegistryScriptDef = Omit<RegistryScript, 'registryKey' | 'import' | 'logo'> & {
  /** Override auto-derived composable name, or false to skip composable registration */
  composableName?: string | false
  /** Server handlers with unresolved paths (resolved automatically by the helper) */
  serverHandlers?: RegistryScriptServerHandler[]
}

async function defineScript(
  resolve: (path: string) => Promise<string>,
  registryKey: string,
  script: RegistryScriptDef,
): Promise<RegistryScript> {
  const { composableName, serverHandlers, ...rest } = script
  const result: RegistryScript = {
    registryKey: registryKey as RegistryScriptKey,
    logo: LOGOS[registryKey as keyof typeof LOGOS],
    ...rest,
  }

  if (composableName !== false) {
    result.import = {
      name: composableName || `useScript${registryKey.charAt(0).toUpperCase()}${registryKey.slice(1)}`,
      from: await resolve(`./runtime/registry/${camelToKebab(registryKey)}`),
    }
  }

  if (serverHandlers) {
    result.serverHandlers = await Promise.all(
      serverHandlers.map(async h => ({ ...h, handler: await resolve(h.handler) })),
    )
  }

  return result
}

// -- Registry --

const ahrefsEndpointPatch = { type: 'replace-new-url-origin', fromDomain: 'analytics.ahrefs.com' } as const
const rybbitEndpointPatch = {
  type: 'replace-src-split',
  separator: '/script.js',
  fromDomain: 'app.rybbit.io',
  appendPath: 'api',
} as const

export async function registry(resolve?: (path: string) => Promise<string>): Promise<RegistryScript[]> {
  resolve = resolve || ((s: string) => Promise.resolve(s))
  const def = (key: string, script: RegistryScriptDef) => defineScript(resolve, key, script)

  return Promise.all([
    // analytics
    def('ahrefsAnalytics', {
      schema: AhrefsAnalyticsOptions,
      label: 'Ahrefs Web Analytics',
      src: 'https://analytics.ahrefs.com/analytics.js',
      category: 'analytics',
      envDefaults: { key: '' },
      bundle: {
        sdkPatches: [ahrefsEndpointPatch],
      },
      proxy: {
        domains: ['analytics.ahrefs.com'],
        privacy: PRIVACY_IP_ONLY,
        sdkPatches: [ahrefsEndpointPatch],
      },
    }),
    def('plausibleAnalytics', {
      label: 'Plausible Analytics',
      category: 'analytics',
      envDefaults: { scriptId: '' },
      bundle: {
        resolve: (options?: PlausibleAnalyticsInput) => {
          // Self-hosted Plausible: when a custom `scriptInput.src` is provided,
          // bundle from that origin instead of the default plausible.io CDN.
          const userSrc = (options as any)?.scriptInput?.src
          if (typeof userSrc === 'string' && userSrc.trim().length > 0)
            return userSrc.trim()
          if (!options?.scriptId)
            throw new TypeError('plausibleAnalytics requires scriptId')
          return `https://plausible.io/js/pa-${options.scriptId}.js`
        },
      },
      proxy: {
        domains: ['plausible.io'],
        privacy: PRIVACY_IP_ONLY,
        autoInject: { field: 'endpoint', target: 'plausible.io/api/event' },
      },
      partytown: {
        forwards: ['plausible'],
      },
    }),
    def('cloudflareWebAnalytics', {
      schema: CloudflareWebAnalyticsOptions,
      label: 'Cloudflare Web Analytics',
      src: 'https://static.cloudflareinsights.com/beacon.min.js',
      category: 'analytics',
      envDefaults: { token: '' },
      bundle: true,
      // Cloudflare RUM cannot collect Worker subrequests. Keep collection in the browser.
      // https://developers.cloudflare.com/web-analytics/faq/#can-i-use-real-user-monitoring-rum-with-cloudflare-workers
      partytown: {
        forwards: ['__cfBeacon'],
      },
    }),
    def('vercelAnalytics', {
      schema: VercelAnalyticsOptions,
      label: 'Vercel Analytics',
      src: 'https://va.vercel-scripts.com/v1/script.js',
      category: 'analytics',
      bundle: true,
      proxy: {
        domains: ['va.vercel-scripts.com', 'vitals.vercel-insights.com'],
        privacy: PRIVACY_IP_ONLY,
        configDomainFields: ['endpoint'],
      },
    }),
    def('posthog', {
      composableName: 'useScriptPostHog',
      schema: PostHogOptions,
      label: 'PostHog',
      src: false,
      category: 'analytics',
      envDefaults: { apiKey: '' },
      proxy: {
        domains: [
          'us-assets.i.posthog.com',
          'us.i.posthog.com',
          'eu-assets.i.posthog.com',
          'eu.i.posthog.com',
        ],
        privacy: PRIVACY_IP_ONLY,
        autoInject: {
          field: 'apiHost',
          resolve: (proxyPrefix, config) => {
            const region = config.region || 'us'
            const host = region === 'eu'
              ? 'eu.i.posthog.com'
              : 'us.i.posthog.com'
            return `${proxyPrefix}/${host}`
          },
        },
        // PostHog supports `apiHost` for self-hosted instances and custom
        // reverse proxies. Without this, custom-host users are 403'd through
        // the proxy because only the SaaS US/EU hosts are allowlisted.
        configDomainFields: ['apiHost'],
      },
    }),
    def('fathomAnalytics', {
      schema: FathomAnalyticsOptions,
      label: 'Fathom Analytics',
      src: 'https://cdn.usefathom.com/script.js',
      category: 'analytics',
      envDefaults: { site: '' },
      // Bundle without proxy: serve the script from the user's origin (faster
      // load, ad-blocker resistant for domain-based blocking) but keep beacons
      // pointed at cdn.usefathom.com via the neutralize-domain-check patch so
      // Fathom sees real client IPs. Proxying is unsupported (see #720).
      bundle: {
        sdkPatches: [
          { type: 'neutralize-domain-check', domain: 'cdn.usefathom.com' },
        ],
      },
    }),
    def('matomoAnalytics', {
      schema: MatomoAnalyticsOptions,
      label: 'Matomo Analytics',
      category: 'analytics',
      envDefaults: { matomoUrl: '' },
      proxy: {
        domains: ['cdn.matomo.cloud'],
        privacy: PRIVACY_IP_ONLY,
        configDomainFields: ['matomoUrl', 'trackerUrl'],
      },
      partytown: {
        forwards: ['_paq.push'],
      },
    }),
    def('rybbitAnalytics', {
      schema: RybbitAnalyticsOptions,
      label: 'Rybbit Analytics',
      category: 'analytics',
      envDefaults: { siteId: '' },
      bundle: {
        sdkPatches: [rybbitEndpointPatch],
        resolve: (options?: RybbitAnalyticsInput) => {
          const host = options?.analyticsHost
          if (host && !host.startsWith('/'))
            return `${host}/script.js`
          return 'https://app.rybbit.io/api/script.js'
        },
      },
      proxy: {
        domains: ['app.rybbit.io'],
        privacy: PRIVACY_IP_ONLY,
        autoInject: { field: 'analyticsHost', target: 'app.rybbit.io/api' },
        sdkPatches: [rybbitEndpointPatch],
      },
    }),
    def('databuddyAnalytics', {
      schema: DatabuddyAnalyticsOptions,
      label: 'Databuddy Analytics',
      category: 'analytics',
      envDefaults: { clientId: '' },
      bundle: {
        resolve: () => 'https://cdn.databuddy.cc/databuddy.js',
      },
      proxy: {
        domains: ['cdn.databuddy.cc', 'basket.databuddy.cc'],
        privacy: PRIVACY_IP_ONLY,
        autoInject: { field: 'apiUrl', target: 'basket.databuddy.cc' },
        configDomainFields: ['scriptUrl'],
      },
    }),
    def('segment', {
      schema: SegmentOptions,
      label: 'Segment',
      category: 'analytics',
      envDefaults: { writeKey: '' },
      bundle: {
        resolve: (options?: SegmentInput) => {
          return joinURL('https://cdn.segment.com/analytics.js/v1', options?.writeKey || '', 'analytics.min.js')
        },
      },
      partytown: {
        forwards: [
          'analytics',
          'analytics.track',
          'analytics.page',
          'analytics.identify',
        ],
      },
    }),
    def('mixpanelAnalytics', {
      schema: MixpanelAnalyticsOptions,
      label: 'Mixpanel',
      category: 'analytics',
      envDefaults: { token: '' },
      bundle: {
        resolve: (options?: MixpanelAnalyticsInput) => {
          if (!options?.token)
            return false
          return 'https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js'
        },
      },
      partytown: {
        forwards: [
          'mixpanel',
          'mixpanel.init',
          'mixpanel.track',
          'mixpanel.identify',
          'mixpanel.people.set',
          'mixpanel.reset',
          'mixpanel.register',
          'mixpanel.opt_in_tracking',
          'mixpanel.opt_out_tracking',
        ],
      },
    }),
    def('pulseAnalytics', {
      schema: PulseAnalyticsOptions,
      label: 'Pulse Analytics',
      src: 'https://js.ciphera.net/script.js',
      category: 'analytics',
      envDefaults: { domain: '' },
      // Bundling needs no SDK patch: the tracker reads data-* from its own
      // script element and posts to `data-api` wherever it is served from.
      bundle: true,
    }),
    def('statableAnalytics', {
      schema: StatableAnalyticsOptions,
      label: 'Statable Analytics',
      category: 'analytics',
      envDefaults: { siteId: '' },
      // Bundling needs no SDK patch: the composable pins `data-id` and
      // `data-tracking-api` on the script element, so the bundled copy keeps
      // reporting to the right site and endpoint.
      bundle: {
        resolve: (options?: StatableAnalyticsInput) => {
          if (!options?.siteId || !/^\d+$/.test(options.siteId))
            return false
          const host = (options.host || 'https://statable.com').replace(/\/+$/, '')
          return `${host}/js/${options.siteId}/s.js`
        },
      },
    }),
    // ad
    def('bingUet', {
      schema: BingUetOptions,
      label: 'Bing UET',
      src: 'https://bat.bing.com/bat.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: true,
      partytown: {
        forwards: ['uetq.push'],
      },
    }),
    def('metaPixel', {
      schema: MetaPixelOptions,
      label: 'Meta Pixel',
      src: 'https://connect.facebook.net/en_US/fbevents.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: true,
      proxy: {
        domains: [
          'connect.facebook.net',
          'www.facebook.com',
          'facebook.com',
          'pixel.facebook.com',
        ],
        privacy: PRIVACY_FULL,
      },
      partytown: {
        forwards: ['fbq'],
      },
    }),
    def('xPixel', {
      schema: XPixelOptions,
      label: 'X Pixel',
      src: 'https://static.ads-twitter.com/uwt.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: true,
      proxy: {
        domains: ['analytics.twitter.com', 'static.ads-twitter.com', 't.co'],
        privacy: PRIVACY_FULL,
      },
      partytown: {
        forwards: ['twq'],
      },
    }),
    def('tiktokPixel', {
      composableName: 'useScriptTikTokPixel',
      schema: TikTokPixelOptions,
      label: 'TikTok Pixel',
      category: 'ad',
      envDefaults: { id: '' },
      // events.js embeds visitor IDs and country, and sets TikTok's _ttp cookie.
      // Fetch it from TikTok in each browser. Bundling freezes those values;
      // proxying drops the vendor cookie and replaces the visitor's location.
      partytown: {
        forwards: [
          'ttq.track',
          'ttq.page',
          'ttq.identify',
          'ttq.grantConsent',
          'ttq.revokeConsent',
          'ttq.holdConsent',
        ],
      },
    }),
    def('snapchatPixel', {
      schema: SnapTrPixelOptions,
      label: 'Snapchat Pixel',
      src: 'https://sc-static.net/scevent.min.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: {
        sdkPatches: [
          { type: 'replace-new-url-host', host: 'sc-static.net' },
        ],
      },
      proxy: {
        domains: ['sc-static.net', 'tr.snapchat.com', 'pixel.tapad.com'],
        privacy: PRIVACY_FULL,
        sdkPatches: [
          { type: 'replace-new-url-host', host: 'sc-static.net' },
          { type: 'replace-script-loader-url', fromDomain: 'tr.snapchat.com', pathPrefix: '/config' },
        ],
      },
      partytown: {
        forwards: ['snaptr'],
      },
    }),
    def('redditPixel', {
      schema: RedditPixelOptions,
      label: 'Reddit Pixel',
      src: 'https://www.redditstatic.com/ads/pixel.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: true,
      proxy: {
        domains: ['www.redditstatic.com', 'alb.reddit.com', 'pixel-config.reddit.com'],
        privacy: PRIVACY_FULL,
      },
      partytown: {
        forwards: ['rdt'],
      },
    }),
    def('linkedinInsight', {
      // explicit override: auto-derived would be `useScriptLinkedinInsight` (lowercase i)
      composableName: 'useScriptLinkedInInsight',
      schema: LinkedInInsightOptions,
      label: 'LinkedIn Insight Tag',
      src: 'https://snap.licdn.com/li.lms-analytics/insight.min.js',
      category: 'ad',
      envDefaults: { id: '' },
      bundle: true,
      proxy: {
        domains: ['snap.licdn.com', 'px.ads.linkedin.com'],
        privacy: PRIVACY_FULL,
      },
      partytown: {
        forwards: ['lintrk'],
      },
    }),
    def('googleAdsense', {
      schema: GoogleAdsenseOptions,
      label: 'Google Adsense',
      category: 'ad',
      envDefaults: { client: '' },
      bundle: {
        resolve: (options?: GoogleAdsenseInput) => {
          if (!options?.client)
            return false
          return withQuery('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', { client: options?.client })
        },
      },
      proxy: 'googleAnalytics',
    }),
    def('carbonAds', {
      composableName: false,
      label: 'Carbon Ads',
      category: 'ad',
      proxy: {
        domains: ['cdn.carbonads.com', 'srv.carbonads.net', 'cdn4.buysellads.net'],
        privacy: PRIVACY_IP_ONLY,
      },
    }),
    // support
    def('intercom', {
      schema: IntercomOptions,
      label: 'Intercom',
      category: 'support',
      envDefaults: { app_id: '' },
      bundle: {
        resolve(options?: IntercomInput) {
          if (!options?.app_id)
            return false
          return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
        },
      },
      proxy: {
        domains: [
          'widget.intercom.io',
          'api-iam.intercom.io',
          'api-iam.eu.intercom.io',
          'api-iam.au.intercom.io',
          'js.intercomcdn.com',
          'downloads.intercomcdn.com',
          'video-messages.intercomcdn.com',
        ],
        privacy: PRIVACY_IP_ONLY,
      },
    }),
    def('hotjar', {
      schema: HotjarOptions,
      label: 'Hotjar',
      category: 'analytics',
      envDefaults: { id: '' },
      bundle: {
        resolve(options?: HotjarInput) {
          if (!options?.id)
            return false
          return withQuery(`https://static.hotjar.com/c/hotjar-${options?.id || ''}.js`, { sv: options?.sv || '6' })
        },
      },
      proxy: {
        domains: [
          'static.hotjar.com',
          'script.hotjar.com',
          'vars.hotjar.com',
          'in.hotjar.com',
          'vc.hotjar.com',
          'vc.hotjar.io',
          'metrics.hotjar.io',
          'insights.hotjar.com',
          'ask.hotjar.io',
          'events.hotjar.io',
          'identify.hotjar.com',
          'surveystats.hotjar.io',
        ],
        privacy: PRIVACY_HEATMAP,
      },
    }),
    def('clarity', {
      schema: ClarityOptions,
      label: 'Clarity',
      category: 'analytics',
      envDefaults: { id: '' },
      bundle: {
        resolve(options?: ClarityInput) {
          if (!options?.id)
            return false
          return `https://www.clarity.ms/tag/${options?.id}`
        },
      },
      proxy: {
        // Clarity buckets visitors across letter/hash-prefixed shards (a/b/c/d/e/k/...).
        // Microsoft adds shards over time, so an enumerated list silently 403s
        // through the proxy when an unlisted letter is rolled out (#728-class bug).
        // `*.clarity.ms` covers the full surface at runtime. Literal hosts are
        // also required because build-time URL rewriting filters wildcards; the
        // bootstrap currently loads its SDK from `scripts`, uploads to `p`, and
        // synchronizes consent through `c`.
        domains: [
          'www.clarity.ms',
          'scripts.clarity.ms',
          'p.clarity.ms',
          'c.clarity.ms',
          '*.clarity.ms',
        ],
        privacy: PRIVACY_HEATMAP,
      },
      partytown: {
        forwards: ['clarity'],
      },
    }),
    // payments
    def('stripe', {
      schema: StripeOptions,
      label: 'Stripe',
      category: 'payments',
    }),
    def('lemonSqueezy', {
      label: 'Lemon Squeezy',
      src: false,
      category: 'payments',
      proxy: {
        domains: ['assets.lemonsqueezy.com', 'app.lemonsqueezy.com'],
        privacy: PRIVACY_IP_ONLY,
      },
    }),
    def('paypal', {
      composableName: 'useScriptPayPal',
      label: 'PayPal',
      src: false,
      envDefaults: { clientId: '' },
      category: 'payments',
    }),
    // video
    def('vimeoPlayer', {
      label: 'Vimeo Player',
      category: 'video',
      bundle: true,
      proxy: {
        domains: [
          'player.vimeo.com',
          'i.vimeocdn.com',
          'f.vimeocdn.com',
          'fresnel.vimeocdn.com',
        ],
        privacy: PRIVACY_IP_ONLY,
      },
    }),
    def('youtubePlayer', {
      composableName: 'useScriptYouTubePlayer',
      label: 'YouTube Player',
      category: 'video',
      bundle: true,
      proxy: {
        domains: [
          'www.youtube.com',
          'www.youtube-nocookie.com',
          'i.ytimg.com',
          'static.doubleclick.net',
        ],
        privacy: PRIVACY_IP_ONLY,
      },
    }),
    // content
    def('googleMaps', {
      schema: GoogleMapsOptions,
      label: 'Google Maps',
      envDefaults: { apiKey: '' },
      category: 'content',
    }),
    def('leaflet', {
      schema: LeafletOptions,
      label: 'Leaflet',
      src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
      category: 'content',
      bundle: true,
    }),
    def('maplibre', {
      composableName: 'useScriptMapLibre',
      schema: MapLibreOptions,
      label: 'MapLibre GL JS',
      // MapLibre GL JS v6 is ESM-only, so it loads from the `maplibre-gl`
      // package rather than a CDN script tag.
      src: false,
      category: 'content',
    }),
    def('blueskyEmbed', {
      composableName: false,
      schema: BlueskyEmbedOptions,
      label: 'Bluesky Embed',
      category: 'content',
      serverHandlers: [
        { route: '/_scripts/embed/bluesky', handler: './runtime/server/bluesky-embed' },
        { route: '/_scripts/embed/bluesky-image', handler: './runtime/server/bluesky-embed-image' },
      ],
    }),
    def('instagramEmbed', {
      composableName: false,
      schema: InstagramEmbedOptions,
      label: 'Instagram Embed',
      category: 'content',
      serverHandlers: [
        { route: '/_scripts/embed/instagram', handler: './runtime/server/instagram-embed' },
        { route: '/_scripts/embed/instagram-image', handler: './runtime/server/instagram-embed-image' },
        { route: '/_scripts/embed/instagram-asset', handler: './runtime/server/instagram-embed-asset' },
      ],
    }),
    def('xEmbed', {
      composableName: false,
      schema: XEmbedOptions,
      label: 'X Embed',
      category: 'content',
      serverHandlers: [
        { route: '/_scripts/embed/x', handler: './runtime/server/x-embed' },
        { route: '/_scripts/embed/x-image', handler: './runtime/server/x-embed-image' },
      ],
    }),
    // support
    def('crisp', {
      schema: CrispOptions,
      label: 'Crisp',
      category: 'support',
      envDefaults: { id: '' },
      bundle: true,
    }),
    // DeskCrew serves one mutable bundle from its own origin and derives its API
    // origin from the executing script's own `src`. Bundling to /_scripts/assets
    // would repoint every widget API call at the consuming site's origin, and
    // proxying would put the consuming site's server in the path of live chat
    // polling. Both capabilities are therefore intentionally absent.
    def('deskcrew', {
      schema: DeskCrewOptions,
      label: 'DeskCrew',
      category: 'support',
      composableName: 'useScriptDeskCrew',
      envDefaults: { widgetKey: '', board: '' },
    }),
    // Bundle/proxy: unverified for Tawk, left off rather than guessed at.
    def('tawkTo', {
      schema: TawkToOptions,
      label: 'Tawk.to',
      category: 'support',
      envDefaults: { propertyId: '', widgetId: '' },
    }),
    // cdn
    def('npm', {
      schema: NpmOptions,
      label: 'NPM',
      category: 'cdn',
      bundle: {
        resolve(options?: NpmInput) {
          return withBase(options?.file || '', `https://unpkg.com/${options?.packageName || ''}@${options?.version || 'latest'}`)
        },
      },
    }),
    // utility
    def('calendly', {
      schema: CalendlyOptions,
      label: 'Calendly',
      src: 'https://assets.calendly.com/assets/external/widget.js',
      category: 'utility',
      bundle: true,
      proxy: {
        // Booking iframes load from calendly.com directly (vendor-hosted) and
        // are intentionally not proxied. Only the widget script + assets are.
        domains: ['assets.calendly.com'],
        privacy: PRIVACY_IP_ONLY,
      },
      partytown: {
        forwards: ['Calendly.initInlineWidget', 'Calendly.initPopupWidget', 'Calendly.initBadgeWidget'],
      },
    }),
    def('googleRecaptcha', {
      schema: GoogleRecaptchaOptions,
      label: 'Google reCAPTCHA',
      envDefaults: { siteKey: '' },
      category: 'utility',
    }),
    def('googleSignIn', {
      schema: GoogleSignInOptions,
      label: 'Google Sign-In',
      src: 'https://accounts.google.com/gsi/client',
      envDefaults: { clientId: '' },
      category: 'utility',
    }),
    def('googleTagManager', {
      schema: GoogleTagManagerOptions,
      label: 'Google Tag Manager',
      category: 'tag-manager',
      envDefaults: { id: '' },
      // gtm.js embeds the request's country and region for consent decisions.
      // A build-time copy would apply the build machine's region to everyone.
    }),
    def('googleAnalytics', {
      schema: GoogleAnalyticsOptions,
      label: 'Google Analytics',
      category: 'analytics',
      envDefaults: { id: '' },
      // gtag.js embeds the request's country and region for consent decisions.
      // Keep the loader remote so each browser receives its own region.
      proxy: {
        // Keep www.googletagmanager.com remote: its loaders contain visitor regions.
        // `www.google.com` covers static URLs (www.google.com/g/collect) rewritten at build time;
        // `www.google.*` covers the geo-localized ga-audiences beacon, which gtag.js dynamically
        // fires to the visitor's local Google cctld (www.google.com.tw, www.google.co.jp, ...).
        domains: [
          'www.google-analytics.com',
          'region1.google-analytics.com',
          'analytics.google.com',
          'stats.g.doubleclick.net',
          'pagead2.googlesyndication.com',
          'www.googleadservices.com',
          'googleads.g.doubleclick.net',
          'www.google.com',
          'www.google.*',
        ],
        privacy: PRIVACY_HEATMAP,
      },
      partytown: {
        forwards: ['dataLayer.push', 'gtag'],
      },
    }),
    def('umamiAnalytics', {
      schema: UmamiAnalyticsOptions,
      label: 'Umami Analytics',
      category: 'analytics',
      envDefaults: { websiteId: '' },
      bundle: {
        resolve: () => 'https://cloud.umami.is/script.js',
      },
      proxy: {
        domains: ['cloud.umami.is', 'api-gateway.umami.dev'],
        privacy: PRIVACY_IP_ONLY,
        autoInject: { field: 'hostUrl', target: 'cloud.umami.is' },
      },
      partytown: {
        forwards: ['umami', 'umami.track'],
      },
    }),
    def('usercentrics', {
      composableName: 'useScriptUsercentrics',
      schema: UsercentricsOptions,
      label: 'Usercentrics',
      // The runtime composable builds the actual script tag so it can include
      // the required `data-ruleset-id` attribute. No bundle/proxy: the CMP
      // must hit the vendor origin (it IS the consent surface, and is exempt
      // from consent gating) so policies/signatures resolve correctly.
      src: 'https://web.cmp.usercentrics.eu/ui/loader.js',
      category: 'utility',
      envDefaults: { rulesetId: '' },
    }),
    def('gravatar', {
      schema: GravatarOptions,
      label: 'Gravatar',
      src: 'https://secure.gravatar.com/js/gprofiles.js',
      category: 'utility',
      bundle: true,
      proxy: {
        domains: ['secure.gravatar.com', 'gravatar.com'],
        privacy: PRIVACY_IP_ONLY,
      },
      serverHandlers: [
        { route: '/_scripts/proxy/gravatar', handler: './runtime/server/gravatar-proxy' },
      ],
    }),
    def('speedcurve', {
      schema: SpeedCurveOptions,
      label: 'SpeedCurve LUX',
      src: false,
      category: 'analytics',
      envDefaults: { id: '' },
      composableName: 'useScriptSpeedCurve',
    }),
  ])
}

// -- Partytown resolve URL generation --

/**
 * Generate a Partytown `resolveUrl` function string for proxy routing.
 * Partytown calls this for every network request made by worker-executed scripts.
 * Only configured proxy domains use `proxyPrefix/<host-or-alias><path>`.
 *
 * `domainAliases` (real domain → path alias) is embedded so worker requests use the
 * same opaque path segment as build-time rewrites, keeping hostnames out of URLs.
 */
export function generatePartytownResolveUrl(proxyPrefix: string, domainAliases: Record<string, string>, proxyDomains: string[]): string {
  return `function(url, location, type) {
  // Google loaders require the visitor's region, even when their origin is configured explicitly.
  if (url.hostname === 'www.googletagmanager.com')
    return;
  var domains = ${JSON.stringify(proxyDomains)};
  var matchDomain = ${matchDomain.toString()};
  if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== location.origin
      && domains.some(function(domain) { return matchDomain(url.hostname, domain); })) {
    var aliases = Object.assign(Object.create(null), ${JSON.stringify(domainAliases)});
    var seg = aliases[url.host] || url.host;
    return new URL(${JSON.stringify(proxyPrefix)} + '/' + seg + url.pathname + url.search, location.origin);
  }
}`
}

// -- Capability resolution --

/**
 * Resolve the effective capabilities for a script by merging:
 * 1. Derive ceiling from script's bundle/proxy/partytown keys
 * 2. Default = ceiling minus proxy and partytown (user must opt in)
 * 3. Apply user overrides from scriptOptions
 * 4. Clamp to ceiling (user can't enable unsupported capabilities)
 * 5. Warn in dev if user tries to exceed ceiling
 */
export function resolveCapabilities(
  script: RegistryScript,
  scriptOptions?: Record<string, any>,
): ScriptCapabilities {
  const ceiling = getCapabilities(script)
  const defaults: ScriptCapabilities = { ...ceiling, proxy: false, partytown: false }

  const resolved: ScriptCapabilities = { ...defaults }

  if (!scriptOptions)
    return resolved

  const overrideKeys: (keyof ScriptCapabilities)[] = ['proxy', 'bundle', 'partytown']

  for (const key of overrideKeys) {
    if (key in scriptOptions) {
      const userValue = scriptOptions[key]
      if (typeof userValue !== 'boolean')
        continue

      if (userValue && !ceiling[key]) {
        if (import.meta.dev) {
          // we can't use our logger here it has deps on nuxt/kit
          console.warn(
            `[nuxt-scripts] Script "${script.registryKey}" does not support capability "${key}". `
            + `This override will be ignored. Supported capabilities: ${JSON.stringify(ceiling)}`,
          )
        }
        continue
      }

      resolved[key] = userValue
    }
  }

  return resolved
}

// -- Proxy config building --

/**
 * Build proxy configs from registry scripts.
 * Each script with proxy capability gets a proxy config.
 * Scripts with a string proxy alias inherit from the referenced script.
 */
export function buildProxyConfigsFromRegistry(
  scripts: RegistryScript[],
  scriptByKey?: Map<string, RegistryScript>,
): Partial<Record<RegistryScriptKey, ProxyConfig>> {
  const configs: Partial<Record<RegistryScriptKey, ProxyConfig>> = {}

  if (!scriptByKey) {
    scriptByKey = new Map()
    for (const script of scripts) {
      if (script.registryKey)
        scriptByKey.set(script.registryKey, script)
    }
  }

  for (const script of scripts) {
    if (!script.registryKey || !script.proxy)
      continue

    const proxyDef = getProxyDef(script, scriptByKey)
    if (!proxyDef?.domains?.length)
      continue

    configs[script.registryKey] = {
      domains: proxyDef.domains.map(d => typeof d === 'string'
        ? d
        : d.domain),
      privacy: proxyDef.privacy || {
        ip: false,
        userAgent: false,
        language: false,
        screen: false,
        timezone: false,
        hardware: false,
      },
      autoInject: proxyDef.autoInject
        ? resolveAutoInject(proxyDef.autoInject)
        : undefined,
      configDomainFields: proxyDef.configDomainFields,
      sdkPatches: proxyDef.sdkPatches,
    }
  }

  return configs
}
