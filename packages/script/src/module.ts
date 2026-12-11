import type { NuxtModule } from '@nuxt/schema'
import type { FetchOptions } from 'ofetch'
import type { ProxyDevtoolsScript } from './devtools'
import type { NormalizedRegistryEntry } from './normalize'
import type { ProxyAliasConfig } from './proxy-alias'
import type {
  ScriptMapLibreAttributionControlProps,
  ScriptMapLibreFullscreenControlEmits,
  ScriptMapLibreFullscreenControlProps,
  ScriptMapLibreGeoJsonEmits,
  ScriptMapLibreGeoJsonLayer,
  ScriptMapLibreGeoJsonProps,
  ScriptMapLibreGeoJsonResource,
  ScriptMapLibreGeolocateControlEmits,
  ScriptMapLibreGeolocateControlProps,
  ScriptMapLibreMapEmits,
  ScriptMapLibreMapExpose,
  ScriptMapLibreMapProps,
  ScriptMapLibreMapSlots,
  ScriptMapLibreMarkerEmits,
  ScriptMapLibreMarkerProps,
  ScriptMapLibreNavigationControlProps,
  ScriptMapLibrePopupEmits,
  ScriptMapLibrePopupProps,
  ScriptMapLibreScaleControlProps,
} from './runtime/components/MapLibre/types'
import type { ProxyPrivacyInput } from './runtime/server/utils/privacy'
import type {
  FirstPartyPrivacy,
  NuxtConfigScriptRegistry,
  NuxtUseScriptInput,
  NuxtUseScriptOptionsSerializable,
  ProxyConfig,
  RegistryScript,
  RegistryScriptKey,
  RegistryScripts,
  ResolvedProxyAutoInject,
} from './runtime/types'
import { existsSync, readFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { relative, resolve } from 'node:path'
import {
  addBuildPlugin,
  addComponentsDir,
  addImports,
  addPluginTemplate,
  addServerHandler,
  addTemplate,
  createResolver,
  defineNuxtModule,
  hasNuxtModule,
} from '@nuxt/kit'
import { defu } from 'defu'
import { satisfies } from 'semver'
import { setupPublicAssetStrategy } from './assets.ts'
import { buildDevtoolsData, buildDevtoolsEntry, setupDevtools } from './devtools.ts'
import { installNuxtModule } from './kit.ts'
import { logger } from './logger.ts'
import { setupNitroRuntimeCompatibility } from './nitro-compatibility.ts'
import { extractRequiredFields, normalizeRegistryConfig } from './normalize.ts'
import { NuxtScriptsCheckScripts } from './plugins/check-scripts.ts'
import { generateInterceptPluginContents } from './plugins/intercept.ts'
import { NuxtScriptBundleTransformer } from './plugins/transform.ts'
import { aliasProxyValue, buildDomainAliasMap, invertAliasMap, isSafeAliasSegment } from './proxy-alias.ts'
import { buildProxyConfigsFromRegistry, generatePartytownResolveUrl, getPartytownForwards, registry, resolveCapabilities } from './registry.ts'
import { ensureNuxtScriptsCacheStorage } from './runtime/server/utils/cache-config.ts'
import { isPublicNetworkHostname } from './runtime/server/utils/network-hostname.ts'
import { registerTypeTemplates, templatePlugin, templateTriggerResolver } from './templates.ts'
import { validateScriptsEnvVars } from './validate-env.ts'

export type { FirstPartyPrivacy }

export type {
  ScriptMapLibreAttributionControlProps,
  ScriptMapLibreFullscreenControlEmits,
  ScriptMapLibreFullscreenControlProps,
  ScriptMapLibreGeoJsonEmits,
  ScriptMapLibreGeoJsonLayer,
  ScriptMapLibreGeoJsonProps,
  ScriptMapLibreGeoJsonResource,
  ScriptMapLibreGeolocateControlEmits,
  ScriptMapLibreGeolocateControlProps,
  ScriptMapLibreMapEmits,
  ScriptMapLibreMapExpose,
  ScriptMapLibreMapProps,
  ScriptMapLibreMapSlots,
  ScriptMapLibreMarkerEmits,
  ScriptMapLibreMarkerProps,
  ScriptMapLibreNavigationControlProps,
  ScriptMapLibrePopupEmits,
  ScriptMapLibrePopupProps,
  ScriptMapLibreScaleControlProps,
}

const UPPER_RE = /([A-Z])/g
const toScreamingSnake = (s: string) => s.replace(UPPER_RE, '_$1').toUpperCase()
const UNHEAD_VERSION_RANGE = '^3.5.0'

function readInstalledPackageVersion(name: string): string | undefined {
  let packagePath: string | undefined
  try {
    packagePath = findPackageJSON(name, import.meta.url)
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ERR_MODULE_NOT_FOUND')
      return
    throw error
  }
  if (!packagePath)
    return
  const parsed = JSON.parse(readFileSync(packagePath, 'utf8')) as { version?: unknown }
  return typeof parsed.version === 'string'
    ? parsed.version
    : undefined
}

export function isProxyEnabled(
  registryKey: string,
  registry?: NuxtConfigScriptRegistry,
  runtimeConfig?: Record<string, any>,
): boolean {
  const entry = registry?.[registryKey] as NormalizedRegistryEntry | undefined
  if (!entry)
    return false
  const [input, scriptOptions] = entry
  const rtEntry = (runtimeConfig?.public?.scripts as Record<string, any> | undefined)?.[registryKey]
  const choices = [
    input?.proxy,
    scriptOptions?.proxy,
    rtEntry?.proxy,
    rtEntry?.scriptOptions?.proxy,
  ]
  return !choices.includes(false) && choices.includes(true)
}

/**
 * Nitro presets with no server runtime: `/_scripts/p/**` cannot be served, so
 * proxy URLs written into bundled scripts would 404/405 in production.
 * Nitro accepts each name in hyphen, underscore, and camelCase form.
 */
export const STATIC_PROXY_PRESETS = [
  'static',
  'github-pages',
  'gitlab-pages',
  'cloudflare-pages-static',
  'netlify-static',
  'vercel-static',
  'zeabur-static',
  'zerops-static',
]

/**
 * Normalize a preset id the way Nitro resolves it: camelCase and underscore
 * spellings (`githubPages`, `github_pages`) map to the hyphen form (`github-pages`).
 */
export function normalizeNitroPreset(preset: string): string {
  return preset.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`).replace(/_/g, '-')
}

/**
 * Whether the build targets static output with no Nitro server runtime.
 * `nuxi generate` and `nuxt build --prerender` set `_generate` and `nitro.static`
 * through CLI overrides; static presets arrive via `nitro.preset`, `NITRO_PRESET`,
 * or `SERVER_PRESET` in any of Nitro's accepted spellings.
 */
export function isStaticProxyTarget(options: { generate?: boolean, nitroStatic?: boolean, preset?: string }): boolean {
  return !!options.generate
    || options.nitroStatic === true
    || STATIC_PROXY_PRESETS.includes(normalizeNitroPreset(options.preset || ''))
}

export function applyAutoInject(
  registry: NuxtConfigScriptRegistry,
  runtimeConfig: Record<string, any>,
  proxyPrefix: string,
  registryKey: string,
  autoInject: ResolvedProxyAutoInject,
  alias?: ProxyAliasConfig,
): void {
  if (!isProxyEnabled(registryKey, registry, runtimeConfig))
    return

  const entry = registry[registryKey] as NormalizedRegistryEntry
  const input = entry[0]

  const rtScripts = runtimeConfig.public?.scripts as Record<string, any> | undefined
  const rtEntry = rtScripts?.[registryKey]

  const config = (rtEntry && typeof rtEntry === 'object')
    ? rtEntry
    : input
  if (!config || config[autoInject.configField])
    return

  const value = aliasProxyValue(autoInject.computeValue(proxyPrefix, config), proxyPrefix, alias)
  input[autoInject.configField] = value

  if (rtEntry && typeof rtEntry === 'object' && rtEntry !== input)
    rtEntry[autoInject.configField] = value
}

const ABSOLUTE_URL_RE = /^[a-z][a-z\d+.-]*:\/\//i

function resolveConfiguredProxyDomain(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return

  const trimmed = value.trim()
  if (!trimmed || (!ABSOLUTE_URL_RE.test(trimmed) && !trimmed.startsWith('//')))
    return

  try {
    const url = new URL(trimmed, 'https://nuxt-scripts.local')
    if (url.protocol !== 'http:' && url.protocol !== 'https:')
      return
    return isPublicNetworkHostname(url.hostname)
      ? url.hostname
      : undefined
  }
  catch {
    // Invalid user-provided proxy domains cannot be normalized.
  }
}

export function resolveConfiguredProxyDomains(
  config: Record<string, any> | undefined,
  proxyConfig?: Pick<ProxyConfig, 'autoInject' | 'configDomainFields'>,
): string[] {
  if (!config || typeof config !== 'object')
    return []

  const domains = new Set<string>()
  const scriptSrc = resolveConfiguredProxyDomain(config.scriptInput?.src)
  if (scriptSrc)
    domains.add(scriptSrc)

  if (proxyConfig?.autoInject?.configField) {
    const endpointDomain = resolveConfiguredProxyDomain(config[proxyConfig.autoInject.configField])
    if (endpointDomain)
      domains.add(endpointDomain)
  }

  for (const field of proxyConfig?.configDomainFields || []) {
    const domain = resolveConfiguredProxyDomain(config[field])
    if (domain)
      domains.add(domain)
  }

  return [...domains].sort()
}

/**
 * Compute missing required fields for a registry entry, using the merged
 * runtimeConfig as source of truth so that env vars and runtimeConfig.public.scripts
 * count toward satisfying the schema.
 */
export function findMissingRequiredFields(
  requiredFields: string[],
  rawInput: Record<string, any> | undefined,
  mergedPublicScript: Record<string, any> | undefined,
): string[] {
  const { scriptOptions: _, ...effectiveInput } = mergedPublicScript ?? rawInput ?? {}
  // `false` and `0` are valid values. An empty string is an unset env default.
  return requiredFields.filter(f => effectiveInput[f] === undefined || effectiveInput[f] === null || effectiveInput[f] === '')
}

/**
 * Resolve each `envDefaults` field from `NUXT_PUBLIC_SCRIPTS_<KEY>_<FIELD>`.
 * A field without an env var keeps its default value.
 */
export function resolveEnvDefaults(
  registryKey: string,
  envDefaults: Record<string, string>,
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const resolved: Record<string, string> = {}
  for (const [field, defaultValue] of Object.entries(envDefaults))
    resolved[field] = env[`NUXT_PUBLIC_SCRIPTS_${toScreamingSnake(registryKey)}_${toScreamingSnake(field)}`] || defaultValue
  return resolved
}

export interface ModuleOptions {
  /**
   * Base path prefix for all script endpoints (proxy and bundled assets).
   *
   * Proxy endpoints are served at `<prefix>/p/**` and bundled assets at `<prefix>/assets/**`.
   *
   * @default '/_scripts'
   * @example '/_tracking'
   */
  prefix?: string
  /**
   * Global privacy override for all proxied scripts.
   *
   * By default (`undefined`), each script uses its own privacy controls from the registry.
   * - `true`: full anonymization (IP, UA, language, screen, timezone, hardware)
   * - `false`: passthrough (still strips sensitive auth headers)
   * - `{ ip: true }`: selective override per flag
   *
   * @default undefined (per-script defaults)
   */
  privacy?: FirstPartyPrivacy
  /**
   * First-party proxy behaviour.
   */
  proxy?: {
    /**
     * Origin for client-facing proxy URLs (intercept plugin, bundle rewrites, registry endpoints).
     * Server routes and bundled assets keep their relative paths.
     *
     * @example 'https://t.example.com'
     */
    origin?: string
    /**
     * Replace third-party hostnames in proxy paths with aliases, so the real domain
     * (e.g. a self-hosted analytics host) never appears in client-facing URLs.
     *
     * - `false` (default): paths embed the verbatim hostname (`/_scripts/p/us.i.posthog.com/...`)
     * - `true`: auto-generate a short opaque alias per domain (`/_scripts/p/a1b2c3d4/...`)
     * - `Record<domain, alias>`: explicit aliases (domain → alias); unlisted domains stay verbatim
     *
     * @default false
     * @example { 'us.i.posthog.com': 'ph', 'analytics.internal.example.com': 'a' }
     */
    alias?: ProxyAliasConfig
  }
  /**
   * The registry of supported third-party scripts. Presence enables types, bundling, and composable auto-imports.
   * Collection proxying requires `proxy: true` on each integration.
   * Scripts only auto-load globally when `trigger` is explicitly set in the config object.
   */
  registry?: NuxtConfigScriptRegistry
  /**
   * Default options for scripts.
   */
  defaultScriptOptions?: NuxtUseScriptOptionsSerializable
  /**
   * Register scripts that should be loaded globally on all pages.
   */
  globals?: Record<string, NuxtUseScriptInput | [NuxtUseScriptInput, NuxtUseScriptOptionsSerializable]>
  /** Configure the way scripts assets are exposed */
  assets?: {
    /**
     * Scripts assets are exposed as public assets as part of the build.
     *
     * TODO Make configurable in future.
     */
    strategy?: 'public'
    /**
     * Fallback to src if bundle fails to load.
     * The default behavior is to stop the bundling process if a script fails to be downloaded.
     * @default false
     */
    fallbackOnSrcOnBundleFail?: boolean
    /**
     * Configure the fetch options used for downloading scripts.
     */
    fetchOptions?: FetchOptions
    /**
     * Cache duration for bundled scripts in milliseconds.
     * Scripts older than this will be re-downloaded during builds.
     * @default 604800000 (7 days)
     */
    cacheMaxAge?: number
    /**
     * Enable automatic integrity hash generation for bundled scripts.
     * When enabled, calculates SRI (Subresource Integrity) hash and injects
     * integrity attribute along with crossorigin="anonymous".
     *
     * @default false
     */
    integrity?: boolean | 'sha256' | 'sha384' | 'sha512'
  }
  /**
   * Enable standalone devtools mode.
   * When enabled, exposes a dev-only API endpoint that bridges script state
   * between the running Nuxt app and a standalone devtools UI.
   * This allows opening the devtools in a separate browser tab and connecting
   * to the dev server without the Nuxt DevTools iframe.
   *
   * @default false
   */
  /** @internal */
  _standaloneDevtools?: boolean
  /**
   * Whether the module is enabled.
   *
   * @default true
   */
  enabled: boolean
  /**
   * Enables debug mode.
   *
   * @false false
   */
  debug: boolean
}

export interface ModuleHooks {
  'scripts:registry': (registry: RegistryScripts) => void | Promise<void>
}

const nuxtModule: NuxtModule<ModuleOptions> = defineNuxtModule<ModuleOptions>({
  meta: {
    name: '@nuxt/scripts',
    configKey: 'scripts',
    compatibility: {
      nuxt: '^4.7.0 || ^5.0.0-0',
    },
  },
  defaults: {
    defaultScriptOptions: {
      trigger: 'onNuxtReady',
    },
    assets: {
      fetchOptions: {
        retry: 3, // Specifies the number of retry attempts for failed fetches.
        retryDelay: 2000, // Specifies the delay (in milliseconds) between retry attempts.
        timeout: 15_000, // Configures the maximum time (in milliseconds) allowed for each fetch attempt.
      },
    },
    enabled: true,
    debug: false,
  },
  async setup(config, nuxt) {
    const { resolve: resolveModule, resolvePath } = createResolver(import.meta.url)
    const { version, name } = JSON.parse(readFileSync(await resolvePath('../package.json'), 'utf8')) as { version: string, name: string }
    nuxt.options.alias['#nuxt-scripts'] = await resolvePath('./runtime')
    const appRuntimeDir = await resolvePath('./runtime/app', { type: 'dir' })
    nuxt.options.alias = { '#nuxt-scripts/app': appRuntimeDir, ...nuxt.options.alias }
    nuxt.options.build.transpile.push(appRuntimeDir)
    nuxt.hook('prepare:types', ({ tsConfig }) => {
      tsConfig.compilerOptions ||= {}
      tsConfig.compilerOptions.paths ||= {}
      const base = resolve(nuxt.options.buildDir, tsConfig.compilerOptions.baseUrl || '.')
      const path = relative(base, appRuntimeDir).replaceAll('\\', '/')
      tsConfig.compilerOptions.paths['#nuxt-scripts/app'] = [path]
      tsConfig.compilerOptions.paths['#nuxt-scripts/app/*'] = [`${path}/*`]
    })
    logger.level = (config.debug || nuxt.options.debug)
      ? 4
      : 3
    if (!config.enabled) {
      // TODO fallback to useHead?
      logger.debug('The module is disabled, skipping setup.')
      return
    }
    const networkDispatcherAlias = '#nuxt-scripts/network-dispatcher'
    const nodeNetworkDispatcherPath = await resolvePath('./runtime/server/utils/network-dispatcher.node')
    const platformNetworkDispatcherPath = await resolvePath('./runtime/server/utils/network-dispatcher.platform')
    nuxt.options.alias = { [networkDispatcherAlias]: nodeNetworkDispatcherPath, ...nuxt.options.alias }
    nuxt.hook('nitro:init', (nitro) => {
      nitro.options.alias[networkDispatcherAlias] = nitro.options.node
        ? nodeNetworkDispatcherPath
        : platformNetworkDispatcherPath
    })
    const nitroVersion = setupNitroRuntimeCompatibility(nuxt)
    if (nuxt.options.dev) {
      await setupDevtools(nuxt, version, { standalone: config._standaloneDevtools })
      if (config._standaloneDevtools) {
        const bridgePath = resolveModule('./runtime/devtools-standalone-bridge.client')
        addPluginTemplate({
          filename: 'modules/nuxt-scripts/devtools-standalone-bridge.client.mjs',
          getContents() {
            return `export { default } from '${bridgePath}'`
          },
        })
      }
    }
    const unheadVersions = [
      [
        '@unhead/vue',
        readInstalledPackageVersion('@unhead/vue'),
      ],
      [
        'unhead',
        readInstalledPackageVersion('unhead'),
      ],
    ] as const
    const incompatibleUnheadPackages = unheadVersions.filter(([, dependencyVersion]) =>
      !dependencyVersion || !satisfies(dependencyVersion, UNHEAD_VERSION_RANGE),
    )
    if (incompatibleUnheadPackages.length) {
      const resolvedVersions = incompatibleUnheadPackages
        .map(([dependency, dependencyVersion]) => `${dependency}=${dependencyVersion
          ? `v${dependencyVersion}`
          : 'missing'}`)
        .join(', ')
      throw new Error(
        `[nuxt-scripts] Nuxt Scripts 2 requires @unhead/vue and unhead ${UNHEAD_VERSION_RANGE}; resolved ${resolvedVersions}. Run \`npx nuxi@latest upgrade --force\` to upgrade Nuxt and refresh its dependencies.`,
      )
    }
    const scripts = await registry(resolvePath) as (RegistryScript & { _importRegistered?: boolean })[]

    // Normalize registry entries to [input, scriptOptions?] tuple form
    // Converts the public flat object form to the internal tuple form.
    if (config.registry) {
      normalizeRegistryConfig(config.registry as Record<string, any>)
      nuxt.options.runtimeConfig.public = nuxt.options.runtimeConfig.public || {}

      // Auto-populate env var defaults for enabled registry scripts so that
      // NUXT_PUBLIC_SCRIPTS_<SCRIPT>_<KEY> works without manual runtimeConfig.
      // Nuxt resolves env vars against runtimeConfig before modules run, so if the
      // user didn't declare the path, env vars are silently dropped. We read
      // process.env directly to recover them.
      const registryWithDefaults: Record<string, any> = {}
      for (const [key, entry] of Object.entries(config.registry)) {
        if (entry === false)
          continue
        const input = (entry as any[])[0]
        const scriptOptions = (entry as any[])[1]
        const envDefaults = scripts.find(s => s.registryKey === key)?.envDefaults
        const base: Record<string, any> = {}
        if (!envDefaults || !Object.keys(envDefaults).length) {
          Object.assign(base, input)
        }
        else {
          // Read process.env for each field, falling back to the static default
          const envResolved: Record<string, string> = {}
          for (const [field, defaultValue] of Object.entries(envDefaults)) {
            const envKey = `NUXT_PUBLIC_SCRIPTS_${toScreamingSnake(key)}_${toScreamingSnake(field)}`
            envResolved[field] = process.env[envKey] || defaultValue
          }
          Object.assign(base, defu(input, envResolved))
        }
        // Inherit loading settings, but keep infrastructure-only triggers at module level.
        if (scriptOptions && Object.keys(scriptOptions).length > 0) {
          const inheritedScriptOptions = { ...scriptOptions }
          if (inheritedScriptOptions.trigger === false)
            delete inheritedScriptOptions.trigger
          base.scriptOptions = inheritedScriptOptions
        }
        registryWithDefaults[key] = base
      }

      nuxt.options.runtimeConfig.public.scripts = defu(
        nuxt.options.runtimeConfig.public.scripts || {},
        registryWithDefaults,
      )
    }

    nuxt.options.runtimeConfig['nuxt-scripts'] = {
      version: version!,
    } as any
    nuxt.options.runtimeConfig.public['nuxt-scripts'] = {
      // expose for devtools
      version: nuxt.options.dev ? version : undefined,
      prefix: config.prefix || '/_scripts',
      defaultScriptOptions: config.defaultScriptOptions as any,
    } as any

    // Build-time constants are replaced inline so internal capability choices
    // cannot be changed through public runtime config.
    const debugConst = JSON.stringify(!!config.debug)
    nuxt.options.vite ||= {}
    nuxt.options.vite.define = {
      ...nuxt.options.vite.define,
      __NUXT_SCRIPTS_DEBUG__: debugConst,
    }
    if (nitroVersion) {
      nuxt.options.nitro ||= {}
      nuxt.options.nitro.replace = {
        ...nuxt.options.nitro.replace,
        __NUXT_SCRIPTS_DEBUG__: debugConst,
      }
    }

    const scriptsBase = config.prefix || '/_scripts'
    const proxyPrefix = `${scriptsBase}/p`
    const clientProxyPrefix = config.proxy?.origin
      ? new URL(proxyPrefix, config.proxy.origin).href
      : proxyPrefix
    const assetsPrefix = `${scriptsBase}/assets`
    const proxyConfigs: Partial<Record<RegistryScriptKey, ProxyConfig>> = {}

    // Static targets (nuxi generate, static presets) have no server runtime to
    // serve the proxy.
    const staticProxyTarget = isStaticProxyTarget({
      // `_generate` arrives untyped through the nuxi generate CLI override. Nitro's
      // preset option already merges CLI args, env, and nuxt.config by module setup.
      generate: (nuxt.options as { _generate?: boolean })._generate,
      nitroStatic: (nuxt.options.nitro as any)?.static,
      preset: (nuxt.options.nitro as any)?.preset || process.env.NITRO_PRESET || process.env.SERVER_PRESET,
    })
    // In dev, sink Vercel Analytics insight POSTs to `/_vercel/insights/*` so
    // they don't 404. Vercel's edge serves this path in production; locally
    // there's no upstream, so we return 204 to keep the script happy.
    if (nuxt.options.dev && config.registry?.vercelAnalytics) {
      addServerHandler({
        route: '/_vercel/insights/**',
        handler: { nuxt: await resolvePath('./runtime/server/vercel-insights-sink') },
      })
    }

    const composables = [
      'useScript',
      'useScriptEventPage',
      'useScriptProxyUrl',
      'useScriptTriggerConsent',
      'useScriptTriggerElement',
      'useScriptTriggerIdleTimeout',
      'useScriptTriggerInteraction',
      'useScriptTriggerServiceWorker',
    ]
    for (const composable of composables) {
      addImports({
        priority: 2,
        name: composable,
        as: composable,
        from: await resolvePath(`./runtime/composables/${composable}`),
      })
    }

    addComponentsDir({
      path: await resolvePath('./runtime/components'),
      pathPrefix: false,
      // Only `.vue` files are components. The sibling `types.ts` and
      // `use*Resource.ts` helpers must not register as global components.
      extensions: ['vue'],
    })

    addTemplate({
      filename: 'nuxt-scripts-trigger-resolver.mjs',
      getContents() {
        return templateTriggerResolver(config.defaultScriptOptions)
      },
    })

    // Build-time snippet sources inlined into `#build/nuxt-scripts-snippets` and
    // imported by runtime composables. Every snippet is always exported (empty
    // until its registry entry is configured) so the static import always
    // resolves, even when the related script isn't registered.
    const snippets: Record<string, () => string | Promise<string>> = {
      async speedcurveLuxSnippet() {
        if (!config.registry?.speedcurve)
          return ''
        const snippetPath = await resolvePath('@speedcurve/lux/dist/lux-snippet.js')
        if (!existsSync(snippetPath)) {
          throw new Error('[nuxt-scripts] useScriptSpeedCurve requires the @speedcurve/lux package. Install it with: npm i -D @speedcurve/lux')
        }
        return readFileSync(snippetPath, 'utf-8')
      },
    }
    addTemplate({
      filename: 'nuxt-scripts-snippets.mjs',
      async getContents() {
        const exports = await Promise.all(
          Object.entries(snippets).map(async ([name, getSource]) =>
            `export const ${name} = ${JSON.stringify(await getSource())}\n`),
        )
        return exports.join('')
      },
    })

    logger.debug('[nuxt-scripts] Proxy prefix:', proxyPrefix)

    for (const script of scripts) {
      if (script.import?.name) {
        addImports({ priority: 2, ...script.import })
        script._importRegistered = true
      }
    }

    // Validate required fields using schemas from registry scripts
    function validateRegistryEntries(findScript: (key: string) => RegistryScript | undefined) {
      for (const [key, entry] of Object.entries(config.registry || {})) {
        if (!entry)
          continue
        const [input, scriptOptions] = entry as [Record<string, any>, any?]
        if (scriptOptions?.skipValidation)
          continue
        const script = findScript(key)
        if (!script?.schema)
          continue
        // Component-only scripts (e.g. xEmbed, instagramEmbed, blueskyEmbed) have
        // required fields that are per-instance props on the <Script*> component.
        // Global registry config is still valid for shared defaults (proxy endpoints
        // etc.), but `trigger` has no effect since the component manages its own
        // lifecycle, and required fields cannot be satisfied from nuxt.config.
        const isComponentOnly = !script.import
        if (isComponentOnly) {
          if (scriptOptions && 'trigger' in scriptOptions && scriptOptions.trigger !== false) {
            const pascal = key.charAt(0).toUpperCase() + key.slice(1)
            logger.warn(
              `[nuxt-scripts] registry.${key}: \`trigger\` has no effect on component-only scripts. `
              + `Render <Script${pascal}> in your template to load the embed.`,
            )
          }
          continue
        }
        // Required-field validation only applies when the script will auto-load.
        // Without a trigger the user supplies fields later via the composable call,
        // so a missing `id` etc. in nuxt.config isn't a problem.
        const willAutoLoad = scriptOptions && 'trigger' in scriptOptions && scriptOptions.trigger !== false
        if (willAutoLoad) {
          const requiredFields = extractRequiredFields(script.schema)
          // Check the merged runtimeConfig (input + env defaults + NUXT_PUBLIC_SCRIPTS_*),
          // not just the raw registry input — required fields may be supplied via env.
          const publicScripts = (nuxt.options.runtimeConfig.public?.scripts ?? {}) as Record<string, Record<string, any>>
          const missing = findMissingRequiredFields(requiredFields, input, publicScripts[key])
          if (missing.length) {
            logger.warn(`[nuxt-scripts] registry.${key}: missing required field${missing.length > 1
              ? 's'
              : ''} ${missing.map(f => `'${f}'`).join(', ')}. The script infrastructure is registered but will not function without ${missing.length > 1
              ? 'them'
              : 'it'}.`)
          }
        }
        // Warn when a user provides input config but no explicit trigger.
        // In v0 all configured scripts auto-loaded; in v1 a trigger is required.
        // trigger: false is valid (explicit infrastructure-only).
        // Only warn for user-provided fields (skip env-var-only defaults).
        const envDefaultKeys = new Set(Object.keys(script.envDefaults || {}))
        const userProvidedFields = Object.keys(input).filter(f => !envDefaultKeys.has(f))
        if (userProvidedFields.length > 0 && (!scriptOptions || !('trigger' in scriptOptions))) {
          logger.warn(
            `[nuxt-scripts] registry.${key}: config provided without a \`trigger\`. `
            + `The script will not auto-load. Add \`trigger: 'onNuxtReady'\` to auto-load, or \`trigger: false\` for infrastructure only. `
            + `See https://scripts.nuxt.com/docs/migration-guide/v0-to-v1`,
          )
        }
      }
    }
    validateRegistryEntries(key => scripts.find(s => s.registryKey === key))

    // Expose globals input via runtimeConfig so it can be overridden per
    // deployment via NUXT_PUBLIC_SCRIPTS_GLOBALS_<KEY>_<FIELD> env vars
    // without rebuilding. The codegen reads + Object.assigns these on plugin setup.
    // Must run in the main setup body — runtimeConfig is locked in before modules:done.
    if (Object.keys(config.globals || {}).length) {
      const globalsRuntime: Record<string, Record<string, any>> = {}
      for (const [k, c] of Object.entries(config.globals || {})) {
        let input: Record<string, any>
        if (typeof c === 'string') {
          input = { src: c }
        }
        else if (Array.isArray(c) && c.length === 2) {
          input = typeof c[0] === 'string'
            ? { src: c[0] }
            : { ...c[0] }
        }
        else if (typeof c === 'object' && c !== null) {
          input = { ...(c as Record<string, any>) }
        }
        else {
          continue
        }
        // scriptOptions / object-triggers are build-time only — they can't
        // round-trip through env vars and stay baked into the generated plugin.
        delete input.trigger
        globalsRuntime[k] = input
      }
      // Top-level `scriptsGlobals` (camelCase, no hyphen) so Nuxt's standard
      // env-var override resolves cleanly: NUXT_PUBLIC_SCRIPTS_GLOBALS_<KEY>_<FIELD>.
      nuxt.options.runtimeConfig.public.scriptsGlobals = defu(
        globalsRuntime,
        nuxt.options.runtimeConfig.public.scriptsGlobals as any,
      ) as any
    }

    nuxt.hooks.hook('modules:done', async () => {
      const registryScripts = [...scripts]

      await nuxt.hooks.callHook('scripts:registry' as any, registryScripts)

      for (const script of registryScripts) {
        if (script.import?.name && !script._importRegistered) {
          addImports({ priority: 3, ...script.import })
        }
      }

      // compare the registryScripts to the original registry to find new scripts
      const registryScriptsWithImport = registryScripts.filter(i => !!i.import?.name) as Required<RegistryScript>[]
      const newScripts = registryScriptsWithImport.filter(i => !scripts.some(r => r.import?.name === i.import.name))

      registerTypeTemplates({ config, newScripts })

      if (Object.keys(config.globals || {}).length || Object.keys(config.registry || {}).length) {
        // create a virtual plugin
        addPluginTemplate({
          filename: `modules/${name!.replace('/', '-')}/plugin.mjs`,
          getContents() {
            return templatePlugin(config, registryScriptsWithImport)
          },
        })
      }
      const renderedScript = nitroVersion
        ? setupPublicAssetStrategy(assetsPrefix).renderedScript
        : undefined

      // Build scriptByKey once, shared across capabilities resolution and proxy setup
      const scriptByKey = new Map<string, RegistryScript>()
      for (const script of registryScripts) {
        if (script.registryKey)
          scriptByKey.set(script.registryKey, script)
      }

      // A hook entry with a new registry key gets the build-time features of a core entry.
      // An entry that reuses a core key does not: the core entry keeps these features.
      // When hook entries share a new key, the first one wins, as in the generated plugin.
      const hookScripts: RegistryScript[] = []
      for (const script of registryScripts) {
        const key = script.registryKey
        if (key && !scripts.some(core => core.registryKey === key) && !hookScripts.some(hook => hook.registryKey === key))
          hookScripts.push(script)
      }
      const publicScripts = (nuxt.options.runtimeConfig.public?.scripts ?? {}) as Record<string, Record<string, any>>
      for (const script of hookScripts) {
        const key = script.registryKey!
        // Runtime config and configured input win over env values.
        if (script.envDefaults && isRegistryKeyEnabled(key))
          publicScripts[key] = defu(publicScripts[key], resolveEnvDefaults(key, script.envDefaults))
        registerServerHandlers(script)
      }
      validateRegistryEntries(key => hookScripts.find(script => script.registryKey === key))
      publishServerEndpoints()

      // Surface env vars under `NUXT_PUBLIC_SCRIPTS_*` that won't be consumed:
      // wrong key (typo / marketing name), wrong field, or script not registered.
      validateScriptsEnvVars(
        [
          ...scripts,
          ...hookScripts,
        ],
        new Set(Object.keys(config.registry || {}).filter(k => (config.registry as any)?.[k] !== false)),
        logger,
        Object.keys(config.globals || {}),
      )

      // Resolve capabilities for each configured script and auto-detect partytown scripts
      const partytownScripts = new Set<string>()

      const proxyConfiguredKeys = new Set<string>()
      const registryKeys = Object.keys(config.registry || {})
      for (const key of registryKeys) {
        const script = scriptByKey.get(key)
        if (!script)
          continue

        // Get per-script options from normalized [input, scriptOptions?] entries
        const entry = (config.registry as Record<string, any>)?.[key]
        const scriptOptions = entry?.[1] || {}
        const inputOptions = entry?.[0] || {}
        // Merge: scriptOptions takes priority over input-level overrides
        const mergedOverrides = {
          ...inputOptions,
          ...scriptOptions,
        }

        const resolved = resolveCapabilities(script, {
          ...mergedOverrides,
          proxy: isProxyEnabled(key, config.registry, nuxt.options.runtimeConfig),
        })

        if (resolved.proxy)
          proxyConfiguredKeys.add(key)

        if (resolved.partytown) {
          partytownScripts.add(key)
          // Auto-configure @nuxtjs/partytown forwards
          const forwards = getPartytownForwards(script)
          if (forwards?.length && hasNuxtModule('@nuxtjs/partytown')) {
            const partytownConfig = (nuxt.options as any).partytown || {}
            const existingForwards = partytownConfig.forward || []
            const newForwards = [
              ...new Set([
                ...existingForwards,
                ...forwards,
              ]),
            ]
            ;(nuxt.options as any).partytown = { ...partytownConfig, forward: newForwards }
          }
          else if (!forwards?.length && import.meta.dev) {
            logger.warn(`[partytown] "${key}" has no known Partytown forwards configured. It may not work correctly or may require manual forward configuration.`)
          }
        }
      }

      // Path alias config — maps real third-party domains to opaque/custom aliases so
      // hostnames don't leak into client-facing proxy URLs. Shared with the transformer.
      const proxyAlias = config.proxy?.alias
      let domainAliases: Record<string, string> = {}

      // Finalize proxy setup: build configs, register intercept plugin, wire devtools.
      // Static targets (nuxi generate, static presets) have no server runtime to
      // serve `/_scripts/p/**`: skip every proxy integration (AST rewrites, intercept
      // plugin, auto-injected endpoints) so collection requests keep their original
      // third-party URLs and work on static hosting.
      if (proxyConfiguredKeys.size && !staticProxyTarget) {
        const builtConfigs = buildProxyConfigsFromRegistry(registryScripts, scriptByKey)
        Object.assign(proxyConfigs, builtConfigs)

        const domainPrivacy: Record<string, ProxyPrivacyInput> = {}
        const plausibleDomains = new Set<string>()
        const unsupportedScripts: string[] = []
        const unmatchedScripts: string[] = []
        let totalDomains = 0
        const devtoolsScripts: ProxyDevtoolsScript[] = []
        const publicScripts = nuxt.options.runtimeConfig.public?.scripts as Record<string, any> | undefined

        for (const key of registryKeys) {
          const script = scriptByKey.get(key)
          if (!script) {
            unmatchedScripts.push(key)
            continue
          }
          if (!proxyConfiguredKeys.has(key))
            continue

          const configKey = (typeof script.proxy === 'string'
            ? script.proxy
            : key) as RegistryScriptKey
          const proxyConfig = proxyConfigs[configKey]
          if (!proxyConfig) {
            proxyConfiguredKeys.delete(key)
            unsupportedScripts.push(key)
            continue
          }

          // Per-script privacy override from user config (stays on input after normalization)
          const entry = (config.registry as Record<string, any>)?.[key]
          const inputPrivacy = entry?.[0]?.privacy
          const runtimeEntry = publicScripts?.[key] && typeof publicScripts[key] === 'object'
            ? publicScripts[key]
            : undefined

          const domains = [
            ...proxyConfig.domains,
            ...[entry?.[0], runtimeEntry].flatMap(source => resolveConfiguredProxyDomains(source, proxyConfig)),
          ]
          for (const domain of domains) {
            domainPrivacy[domain] = inputPrivacy ?? proxyConfig.privacy
            totalDomains++
            if (configKey === 'plausibleAnalytics')
              plausibleDomains.add(domain)
          }

          if (proxyConfig.autoInject && config.registry)
            applyAutoInject(config.registry, nuxt.options.runtimeConfig, clientProxyPrefix, key, proxyConfig.autoInject, proxyAlias)

          if (nuxt.options.dev)
            devtoolsScripts.push(buildDevtoolsEntry(key, script, configKey, proxyConfig))
        }

        if (unmatchedScripts.length) {
          logger.warn(
            `Proxy mode: could not find registry scripts for: ${unmatchedScripts.join(', ')}.\n`
            + 'These scripts will not have proxy routes registered.',
          )
        }
        if (unsupportedScripts.length && nuxt.options.dev) {
          logger.warn(
            `Proxy mode is enabled but these scripts don't support it yet: ${unsupportedScripts.join(', ')}.\n`
            + 'They will load directly from third-party servers.',
          )
        }

        // Build the domain → alias map from every proxied domain, then warn on any
        // collision (two domains resolving to the same alias would mis-route at runtime).
        domainAliases = buildDomainAliasMap(Object.keys(domainPrivacy), proxyAlias)
        // Validate aliases at the build boundary so the runtime map is unambiguous:
        // every alias must be a safe single path segment, unique, and must not equal a
        // real proxied domain (else the verbatim-hostname fallback could pick the wrong one).
        const realDomains = new Set(Object.keys(domainPrivacy))
        const aliasOwner = new Map<string, string>()
        for (const [domain, alias] of Object.entries(domainAliases)) {
          if (!isSafeAliasSegment(alias))
            throw new Error(`[nuxt-scripts] Invalid proxy alias "${alias}" for "${domain}": use a single URL-safe path segment (letters, digits, '-', '_', '.').`)
          if (realDomains.has(alias))
            throw new Error(`[nuxt-scripts] Proxy alias "${alias}" for "${domain}" collides with proxied domain "${alias}". Pick an alias that is not also a proxied hostname.`)
          const prev = aliasOwner.get(alias)
          if (prev)
            throw new Error(`[nuxt-scripts] Proxy alias collision: "${prev}" and "${domain}" both map to "${alias}". Give each domain a unique alias.`)
          aliasOwner.set(alias, domain)
        }
        const aliasToDomain = invertAliasMap(domainAliases)
        const proxyDomains = Object.keys(domainPrivacy)
        if (proxyDomains.length > 0) {
          addServerHandler({
            route: `${proxyPrefix}/**`,
            handler: { nuxt: await resolvePath('./runtime/server/proxy-handler') },
          })
        }
        if (proxyConfiguredKeys.has('googleAnalytics')) {
          nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
            {
              proxyEndpoints: {
                googleAnalytics: aliasProxyValue(`${clientProxyPrefix}/www.google-analytics.com`, clientProxyPrefix, proxyAlias),
              },
            },
            nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
          ) as any
        }

        if (proxyDomains.length > 0) {
          addPluginTemplate({
            filename: 'nuxt-scripts-intercept.client.mjs',
            getContents() {
              return generateInterceptPluginContents(clientProxyPrefix, { testMode: !!nuxt.options.test, domainAliases, domains: proxyDomains })
            },
          })
        }

        // Server-side proxy config
        nuxt.options.runtimeConfig['nuxt-scripts-proxy'] = {
          proxyPrefix,
          domainPrivacy,
          plausibleDomains: [...plausibleDomains],
          aliasToDomain,
          privacy: config.privacy,
        } as any

        const privacyLabel = config.privacy === undefined
          ? 'per-script'
          : typeof config.privacy === 'boolean'
            ? (config.privacy ? 'anonymize' : 'passthrough')
            : 'custom'

        if (totalDomains > 0 && nuxt.options.dev) {
          logger.success(`Proxy mode enabled for ${registryKeys.length} script(s), ${totalDomains} domain(s) proxied (privacy: ${privacyLabel})`)
        }

        // Expose devtools data
        if (nuxt.options.dev) {
          nuxt.options.runtimeConfig.public['nuxt-scripts-devtools'] = buildDevtoolsData(proxyPrefix, privacyLabel, devtoolsScripts, aliasToDomain) as any
        }

        // Auto-configure Partytown resolveUrl for proxy
        if (partytownScripts.size && hasNuxtModule('@nuxtjs/partytown')) {
          const partytownConfig = (nuxt.options as any).partytown || {}
          if (!partytownConfig.resolveUrl) {
            partytownConfig.resolveUrl = generatePartytownResolveUrl(clientProxyPrefix, domainAliases, proxyDomains)
            ;(nuxt.options as any).partytown = partytownConfig
            logger.info('[partytown] Auto-configured resolveUrl for proxy')
          }
          else {
            logger.warn('[partytown] Custom resolveUrl already set. Add proxy rules to your resolveUrl manually.')
          }
        }
      }
      else if (proxyConfiguredKeys.size) {
        logger.warn(
          `[nuxt-scripts] Static output detected (nuxi generate or a static Nitro preset); the scripts proxy requires a server runtime.\n`
          + `Proxying and its privacy anonymization are disabled for: ${Array.from(proxyConfiguredKeys).join(', ')}. Scripts still bundle, and their requests go directly to their third-party origins.\n`
          + `Deploy the Nuxt server output (nuxt build) to enable proxying.`,
        )
      }

      const moduleInstallPromises: Map<string, () => Promise<boolean> | undefined> = new Map()

      // Only guards against `await $script` in dev. `addBuildPlugin`'s `dev` option cannot
      // express "dev builds only": it skips on `dev: false`, and `nuxt.options.build` is
      // always truthy, so the check has to happen here.
      if (nuxt.options.dev)
        addBuildPlugin(NuxtScriptsCheckScripts())
      addBuildPlugin(NuxtScriptBundleTransformer({
        nuxt,
        scripts: registryScriptsWithImport,
        registryConfig: nuxt.options.runtimeConfig.public.scripts as Record<string, any> | undefined,
        proxyConfigs,
        proxyConfiguredKeys,
        proxyPrefix: clientProxyPrefix,
        domainAliases,
        partytownScripts,
        moduleDetected(module) {
          if (nuxt.options.dev && module !== '@nuxt/scripts' && !moduleInstallPromises.has(module) && !hasNuxtModule(module))
            moduleInstallPromises.set(module, () => installNuxtModule(module))
        },
        assetsBaseURL: assetsPrefix,
        // Bundled scripts are published and served through Nitro.
        bundle: !!nitroVersion,
        fallbackOnSrcOnBundleFail: config.assets?.fallbackOnSrcOnBundleFail,
        fetchOptions: config.assets?.fetchOptions,
        cacheMaxAge: config.assets?.cacheMaxAge,
        integrity: config.assets?.integrity,
        renderedScript,
      }))

      nuxt.hooks.hook('build:done', async () => {
        const initPromise = [
          ...moduleInstallPromises.values(),
        ]
        for (const p of initPromise)
          await p?.()
      })
    })

    // Register server handlers for enabled registry scripts
    const scriptsPrefix = config.prefix || '/_scripts'
    const enabledEndpoints: Record<string, boolean> = {}
    // Normalization deletes `false` entries. The own-key check stops a key such as
    // `toString` from matching an inherited `Object.prototype` value.
    function isRegistryKeyEnabled(key: string) {
      return !!config.registry && Object.hasOwn(config.registry, key) && !!config.registry[key as keyof typeof config.registry]
    }
    const unsupportedEndpoints: string[] = []
    function registerServerHandlers(script: RegistryScript) {
      if (!script.serverHandlers?.length || !script.registryKey)
        return

      if (!isRegistryKeyEnabled(script.registryKey))
        return

      enabledEndpoints[script.registryKey] = !!nitroVersion
      // Registry handlers cache upstream responses with Nitro's `defineCachedFunction`.
      if (nitroVersion) {
        for (const handler of script.serverHandlers) {
          const resolvedRoute = handler.route.replace('/_scripts', scriptsPrefix)
          addServerHandler({
            route: resolvedRoute,
            handler: handler.handler,
            middleware: handler.middleware,
          })
        }
      }
      else {
        unsupportedEndpoints.push(script.registryKey)
      }

      // Script-specific runtimeConfig setup
      if (script.registryKey === 'gravatar') {
        // After normalization, all entries are [input, scriptOptions?]
        const gravatarConfig = (config.registry?.gravatar as any[])?.[0] || {}
        nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
          {
            gravatarProxy: { cacheMaxAge: gravatarConfig.cacheMaxAge ?? 3600 },
          },
          nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
        ) as any
      }
    }
    for (const script of scripts)
      registerServerHandlers(script)

    // Nitro's default memory storage has no eviction policy. Every proxy and
    // embed cache shares this bounded mount, including proxy-only registries
    // without dedicated server handlers. Preserve application-supplied mounts.
    const cacheDriver = await resolvePath('./runtime/server/utils/lru-cache-driver')
    if (nitroVersion === 3) {
      // Nitro v3 merges `kv` from `nitro.config.ts` under the inline Nuxt config, so a
      // default set here would replace an application mount declared there. Add it
      // once the options are resolved instead; mounts are read again at build time.
      nuxt.hook('nitro:init', (nitro) => {
        ensureNuxtScriptsCacheStorage(nitro.options as any, cacheDriver, 3)
      })
    }
    else if (nitroVersion === 2) {
      ensureNuxtScriptsCacheStorage(nuxt.options.nitro as any, cacheDriver)
    }

    // Setup publishes core endpoints. `modules:done` publishes them again with hook entries.
    function publishServerEndpoints() {
      const unsupported = unsupportedEndpoints.splice(0)
      if (unsupported.length) {
        const builder = nuxt.options.server?.builder
        const builderName = typeof builder === 'string'
          ? `the \`${builder}\` server builder`
          : 'this server builder'
        logger.warn(`[nuxt-scripts] Server endpoints for ${unsupported.map(key => `\`${key}\``).join(', ')} are not registered: they need Nitro, which is not available with ${builderName}.`)
      }

      // Publish enabled endpoints to client for component opt-in checks
      nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
        { endpoints: enabledEndpoints },
        nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
      ) as any
    }
    publishServerEndpoints()
  },
})

export default nuxtModule
