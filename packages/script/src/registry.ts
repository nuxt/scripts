import type { ScriptDefinition } from './runtime/registry/definition'
import type { ProxyPrivacyInput } from './runtime/server/utils/privacy'
import type { ProxyAutoInject, ProxyCapability, ProxyConfig, RegistryScript, RegistryScriptKey, ResolvedProxyAutoInject, ScriptCapabilities } from './runtime/types'
import { builtins } from './runtime/registry.generated.ts'
import { matchDomain } from './runtime/server/utils/match-domain.ts'

export { PRIVACY_FULL, PRIVACY_HEATMAP, PRIVACY_IP_ONLY, PRIVACY_NONE } from './runtime/registry/definition.ts'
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

// Build the synchronous docs view without resolving Nuxt paths or loading composables.
const definitions = new Map<string, ScriptDefinition>(builtins.map(({ key, create }) => [key, create()]))

export const registryMeta: RegistryScriptMeta[] = builtins.map(({ key, composableName }) => {
  const definition = definitions.get(key)!
  const { label, category, proxy, bundle, partytown } = definition
  const capabilities: ScriptCapabilities = {}
  if (bundle)
    capabilities.bundle = true
  if (proxy)
    capabilities.proxy = true
  if (partytown)
    capabilities.partytown = true
  return {
    key,
    label,
    category,
    composableName,
    capabilities,
    privacy: getProxyDef(definition, definitions)?.privacy ?? null,
  }
})

export async function registry(resolve: (path: string) => Promise<string> = async path => path): Promise<RegistryScript[]> {
  // Registry hooks can change nested proxy and bundle settings for one app.
  return Promise.all(builtins.map(async ({ key, slug, composableName, create }) => {
    const { stats: _stats, serverHandlers, ...rest } = create()
    const script: RegistryScript = { registryKey: key, ...rest }
    if (composableName) {
      script.import = {
        name: composableName,
        from: await resolve(`./runtime/registry/${slug}/index`),
      }
    }
    if (serverHandlers) {
      script.serverHandlers = await Promise.all(
        serverHandlers.map(async h => ({ ...h, handler: await resolve(h.handler) })),
      )
    }
    return script
  }))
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
      domains: proxyDef.domains.map(d => typeof d === 'string' ? d : d.domain),
      privacy: proxyDef.privacy || { ip: false, userAgent: false, language: false, screen: false, timezone: false, hardware: false },
      autoInject: proxyDef.autoInject ? resolveAutoInject(proxyDef.autoInject) : undefined,
      configDomainFields: proxyDef.configDomainFields,
      sdkPatches: proxyDef.sdkPatches,
    }
  }

  return configs
}
