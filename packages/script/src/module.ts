import type { NuxtModule } from '@nuxt/schema'
import type { FetchOptions } from 'ofetch'
import type { ProxyDevtoolsScript } from './devtools'
import type { NormalizedRegistryEntry } from './normalize'
import type { ProxyAliasConfig } from './proxy-alias'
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
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { open as openFile, stat, unlink } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import {
  addBuildPlugin,
  addComponentsDir,
  addImports,
  addPlugin,
  addPluginTemplate,
  addServerHandler,
  addTemplate,
  createResolver,
  defineNuxtModule,
  getNitroVersion,
  hasNuxtModule,
} from '@nuxt/kit'
import { defu } from 'defu'
import { dirname, resolve as resolvePath_ } from 'pathe'
import { readPackageJSON, resolvePackageJSON } from 'pkg-types'
import { setupPublicAssetStrategy } from './assets'
import { buildDevtoolsData, buildDevtoolsEntry, setupDevtools } from './devtools'
import { installNuxtModule } from './kit'
import { logger } from './logger'
import { setupNitroRuntimeCompatibility } from './nitro-compatibility'
import { extractRequiredFields, migrateDeprecatedRegistryKeys, normalizeRegistryConfig } from './normalize'
import { NuxtScriptsCheckScripts } from './plugins/check-scripts'
import { generateInterceptPluginContents } from './plugins/intercept'
import { NuxtScriptBundleTransformer } from './plugins/transform'
import { aliasProxyValue, buildDomainAliasMap, invertAliasMap, isSafeAliasSegment } from './proxy-alias'
import { buildProxyConfigsFromRegistry, generatePartytownResolveUrl, getPartytownForwards, registry, resolveCapabilities } from './registry'
import { ensureNuxtScriptsCacheStorage } from './runtime/server/utils/cache-config'
import { isPublicNetworkHostname } from './runtime/server/utils/network-hostname'
import { registerTypeTemplates, templatePlugin, templateTriggerResolver } from './templates'
import { hasUnheadSourceLessScriptLoaderFile } from './unhead-features'
import { validateScriptsEnvVars } from './validate-env'

export type { FirstPartyPrivacy }

/**
 * Partytown forward config for registry scripts.
 * Scripts not listed here are likely incompatible due to DOM access requirements.
 * @see https://partytown.qwik.dev/forwarding-events
 */
// Matches self-closing PascalCase or kebab-case tags starting with "Script"/"script-"
// e.g. <ScriptYouTubePlayer video-id="x" /> or <script-youtube-player />
const SELF_CLOSING_SCRIPT_RE = /<((?:Script[A-Z]|script-)\w[\w-]*)\b([^>]*?)\/\s*>/g

/**
 * Expand self-closing `<Script*>` component tags in page files to work around
 * a Nuxt core regex issue (nuxt `SFC_SCRIPT_RE` uses case-insensitive matching).
 */
function fixSelfClosingScriptComponents(nuxt: any) {
  function expandTags(content: string): string | null {
    SELF_CLOSING_SCRIPT_RE.lastIndex = 0
    if (!SELF_CLOSING_SCRIPT_RE.test(content))
      return null
    SELF_CLOSING_SCRIPT_RE.lastIndex = 0
    return content.replace(SELF_CLOSING_SCRIPT_RE, (_, tag, attrs) => `<${tag}${attrs.trimEnd()}></${tag}>`)
  }

  function fixFile(filePath: string) {
    if (!existsSync(filePath))
      return
    const content = readFileSync(filePath, 'utf-8')
    const fixed = expandTags(content)
    if (fixed)
      nuxt.vfs[filePath] = fixed
  }

  function scanDir(dir: string) {
    if (!existsSync(dir))
      return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = resolvePath_(dir, entry.name)
      if (entry.isDirectory())
        scanDir(fullPath)
      else if (entry.name.endsWith('.vue'))
        fixFile(fullPath)
    }
  }

  const pagesDirs = new Set<string>()
  for (const layer of nuxt.options._layers) {
    pagesDirs.add(resolvePath_(
      layer.config.srcDir,
      layer.config.dir?.pages || 'pages',
    ))
  }
  for (const dir of pagesDirs) scanDir(dir)

  // Keep VFS entries fresh during dev HMR
  if (nuxt.options.dev) {
    nuxt.hook('builder:watch', (_event: string, relativePath: string) => {
      if (!relativePath.endsWith('.vue'))
        return
      for (const layer of nuxt.options._layers) {
        const fullPath = resolvePath_(layer.config.srcDir, relativePath)
        for (const dir of pagesDirs) {
          if (fullPath.startsWith(`${dir}/`)) {
            fixFile(fullPath)
            return
          }
        }
      }
    })
  }
}

const UPPER_RE = /([A-Z])/g
const toScreamingSnake = (s: string) => s.replace(UPPER_RE, '_$1').toUpperCase()

const PROXY_SECRET_ENV_KEY = 'NUXT_SCRIPTS_PROXY_SECRET'
const PROXY_SECRET_ENV_LINE_RE = /^NUXT_SCRIPTS_PROXY_SECRET=.*$/m
const PROXY_SECRET_ENV_VALUE_RE = /^NUXT_SCRIPTS_PROXY_SECRET=(.+)$/m
const PROXY_SECRET_LOCK_RETRY_MS = 10
const PROXY_SECRET_LOCK_TIMEOUT_MS = 2000

async function withProxySecretFileLock<T>(envPath: string, effect: () => T): Promise<T> {
  const lockPath = `${envPath}.nuxt-scripts.lock`
  const deadline = Date.now() + PROXY_SECRET_LOCK_TIMEOUT_MS
  let lockHandle: Awaited<ReturnType<typeof openFile>> | undefined

  while (!lockHandle) {
    const acquisition = await openFile(lockPath, 'wx')
      .then(handle => ({ _tag: 'Acquired' as const, handle }))
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST')
          return { _tag: 'Busy' as const }
        throw error
      })

    if (acquisition._tag === 'Acquired') {
      lockHandle = acquisition.handle
      break
    }

    const existingLock = await stat(lockPath)
      .then(lockStat => ({ _tag: 'Found' as const, mtimeMs: lockStat.mtimeMs }))
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT')
          return { _tag: 'Missing' as const }
        throw error
      })
    if (existingLock._tag === 'Found' && Date.now() - existingLock.mtimeMs >= PROXY_SECRET_LOCK_TIMEOUT_MS) {
      await unlink(lockPath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT')
          throw error
      })
      continue
    }
    if (Date.now() >= deadline)
      throw Object.assign(new Error('Timed out waiting for proxy secret file lock'), { code: 'ETIMEDOUT' })
    await delay(PROXY_SECRET_LOCK_RETRY_MS)
  }

  let effectResult: { _tag: 'Success', value: T } | { _tag: 'Failure', error: unknown }
  try {
    effectResult = { _tag: 'Success', value: effect() }
  }
  catch (error) {
    effectResult = { _tag: 'Failure', error }
  }

  const closeResult = await lockHandle.close()
    .then(() => ({ _tag: 'Success' as const }))
    .catch((error: Error) => ({ _tag: 'Failure' as const, error }))
  const unlinkResult = await unlink(lockPath)
    .then(() => ({ _tag: 'Success' as const }))
    .catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT'
      ? { _tag: 'Success' as const }
      : { _tag: 'Failure' as const, error })

  if (closeResult._tag === 'Failure')
    logger.warn(`[security] Failed to close the proxy secret lock: ${closeResult.error.message}`)
  if (unlinkResult._tag === 'Failure')
    logger.warn(`[security] Failed to remove the proxy secret lock: ${unlinkResult.error.message}`)
  if (effectResult._tag === 'Failure')
    throw effectResult.error
  return effectResult.value
}

export interface ResolvedProxySecret {
  secret: string
  /** True when the secret exists only in memory (dev-only fallback; won't survive restarts). */
  ephemeral: boolean
  /** Where the secret came from, for logging. */
  source: 'config' | 'env' | 'dotenv-generated' | 'memory-generated'
}

/**
 * Resolve the HMAC signing secret used for proxy URL signing.
 *
 * Precedence:
 * 1. `scripts.security.secret` in nuxt.config
 * 2. `NUXT_SCRIPTS_PROXY_SECRET` env var
 * 3. Dev-only auto-generation: write to `.env` (or keep in memory as last resort)
 * 4. Empty string (prod without secret; caller decides whether this is fatal)
 */
export async function resolveProxySecret(
  rootDir: string,
  isDev: boolean,
  configSecret?: string,
  autoGenerate: boolean = true,
): Promise<ResolvedProxySecret | undefined> {
  if (configSecret)
    return { secret: configSecret, ephemeral: false, source: 'config' }

  const envSecret = process.env[PROXY_SECRET_ENV_KEY]
  if (envSecret)
    return { secret: envSecret, ephemeral: false, source: 'env' }

  if (!isDev || !autoGenerate)
    return undefined

  // Dev fallback: generate a 32-byte hex secret and try to persist to .env.
  // Persisting matters because the same dev machine restarts many times and
  // we don't want signed URLs cached in the browser to stop working across HMR.
  const secret = randomBytes(32).toString('hex')
  const envPath = resolvePath_(rootDir, '.env')
  const line = `${PROXY_SECRET_ENV_KEY}=${secret}\n`

  try {
    const persistedSecret = await withProxySecretFileLock(envPath, () => {
      if (existsSync(envPath)) {
        const contents = readFileSync(envPath, 'utf-8')
        const existingSecret = contents.match(PROXY_SECRET_ENV_VALUE_RE)?.[1]?.trim()
        if (existingSecret)
          return existingSecret
        if (PROXY_SECRET_ENV_LINE_RE.test(contents)) {
          // An empty declaration suppresses dotenv fallback on future starts.
          // Replace it in place so the generated secret remains stable.
          writeFileSync(envPath, contents.replace(PROXY_SECRET_ENV_LINE_RE, `${PROXY_SECRET_ENV_KEY}=${secret}`))
        }
        else {
          appendFileSync(envPath, contents.endsWith('\n') ? line : `\n${line}`)
        }
      }
      else {
        writeFileSync(envPath, `# Generated by @nuxt/scripts\n${line}`)
      }
      return secret
    })
    // Also populate process.env so that anything reading it later in the same
    // dev process (e.g. child workers) sees the value without a restart.
    process.env[PROXY_SECRET_ENV_KEY] = persistedSecret
    return { secret: persistedSecret, ephemeral: false, source: 'dotenv-generated' }
  }
  catch {
    // Writing .env failed (read-only FS, permission denied). Fall back to
    // in-memory only; URLs signed this session won't verify after restart.
    process.env[PROXY_SECRET_ENV_KEY] = secret
    return { secret, ephemeral: true, source: 'memory-generated' }
  }
}

export function isProxyDisabled(
  registryKey: string,
  registry?: NuxtConfigScriptRegistry,
  runtimeConfig?: Record<string, any>,
): boolean {
  const entry = registry?.[registryKey] as NormalizedRegistryEntry | undefined
  if (!entry)
    return true
  const [input, scriptOptions] = entry
  const rtEntry = (runtimeConfig?.public?.scripts as Record<string, any> | undefined)?.[registryKey]
  const flags = [input?.proxy, scriptOptions?.proxy, rtEntry?.proxy, rtEntry?.scriptOptions?.proxy]
  return flags.includes(false) || !flags.includes(true)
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
  if (isProxyDisabled(registryKey, registry, runtimeConfig))
    return

  const entry = registry[registryKey] as NormalizedRegistryEntry
  const input = entry[0]

  const rtScripts = runtimeConfig.public?.scripts as Record<string, any> | undefined
  const rtEntry = rtScripts?.[registryKey]

  const config = (rtEntry && typeof rtEntry === 'object') ? rtEntry : input
  if (!config || config[autoInject.configField])
    return

  config[autoInject.configField] = aliasProxyValue(autoInject.computeValue(proxyPrefix, config), proxyPrefix, alias)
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
    return isPublicNetworkHostname(url.hostname) ? url.hostname : undefined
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
  return requiredFields.filter(f => !effectiveInput[f])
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
   * The registry of supported third-party scripts. Set `proxy: true` to enable collection proxying for a supported entry.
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
   * Proxy endpoint security.
   *
   * Several proxy endpoints (Google Static Maps, Geocode, Gravatar, embed image proxies)
   * inject server-side API keys or forward requests to third-party services. Without
   * signing, these are open to cost/quota abuse. Enable signing to require that only
   * URLs generated server-side (during SSR/prerender, or via `/_scripts/sign`) are
   * accepted.
   *
   * The secret must be deterministic across deployments so that prerendered URLs
   * remain valid. Set it via `NUXT_SCRIPTS_PROXY_SECRET` or `security.secret`.
   *
   * Set to `false` to disable proxy security entirely: no secret is resolved or
   * auto-generated, no page token is injected into the SSR payload, and proxy
   * endpoints pass requests through without signature verification.
   */
  security?: false | {
    /**
     * HMAC secret used to sign proxy URLs.
     *
     * Falls back to `process.env.NUXT_SCRIPTS_PROXY_SECRET` if unset. In dev,
     * the module auto-generates a secret into your `.env` file when neither is
     * provided (disable via `autoGenerateSecret: false`). In production, a
     * missing secret logs a warning; proxy endpoints remain functional but unprotected.
     *
     * Generate one with: `npx @nuxt/scripts generate-secret`
     */
    secret?: string
    /**
     * Automatically generate and persist a signing secret to `.env` when running
     * `nuxt dev` without one configured.
     *
     * @default true
     */
    autoGenerateSecret?: boolean
    /**
     * How long (in seconds) a page token issued during SSR remains valid on the
     * client. Client-driven proxy requests (dynamic fetches, runtime image
     * helpers) attach this token so `withSigning` accepts them without each URL
     * being HMAC-signed up front.
     *
     * The default of 1 hour is safe for SSR; for SSG or prerendered routes,
     * deployed HTML carries the build-time token, so bump this (e.g. `2592000`
     * for 30 days) to keep client-side proxy calls working after the build.
     * Longer TTLs widen the replay window if a token is scraped, so prefer the
     * shortest value that covers your cache horizon.
     *
     * @default 3600
     */
    pageTokenMaxAge?: number
  }
  /**
   * Google Static Maps proxy configuration.
   * Proxies static map images through your server to fix CORS issues and enable caching.
   */
  googleStaticMapsProxy?: {
    /**
     * Enable proxying Google Static Maps through your own origin.
     * @default false
     */
    enabled?: boolean
    /**
     * Cache duration for static map images in seconds.
     * @default 3600 (1 hour)
     */
    cacheMaxAge?: number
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
      nuxt: '>=3.16',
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
    googleStaticMapsProxy: {
      enabled: false,
      cacheMaxAge: 3600,
    },
    enabled: true,
    debug: false,
  },
  async setup(config, nuxt) {
    const { resolve: resolveModule, resolvePath } = createResolver(import.meta.url)
    const { version, name } = await readPackageJSON(await resolvePath('../package.json'))
    nuxt.options.alias['#nuxt-scripts'] = await resolvePath('./runtime')
    logger.level = (config.debug || nuxt.options.debug) ? 4 : 3
    if (!config.enabled) {
      // TODO fallback to useHead?
      logger.debug('The module is disabled, skipping setup.')
      return
    }
    const networkDispatcherAlias = '#nuxt-scripts/network-dispatcher'
    const nodeNetworkDispatcherPath = await resolvePath('./runtime/server/utils/network-dispatcher.node')
    const platformNetworkDispatcherPath = await resolvePath('./runtime/server/utils/network-dispatcher.platform')
    nuxt.options.alias[networkDispatcherAlias] = nodeNetworkDispatcherPath
    nuxt.hook('nitro:init', (nitro) => {
      nitro.options.alias[networkDispatcherAlias] = nitro.options.node
        ? nodeNetworkDispatcherPath
        : platformNetworkDispatcherPath
    })
    await setupNitroRuntimeCompatibility(nuxt)
    if (nuxt.options.dev) {
      setupDevtools(nuxt, { standalone: config._standaloneDevtools })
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
    // If Unhead cannot be resolved, retain the compatibility implementation.
    const unheadScriptsAlias = nuxt.options.alias['@unhead/vue/scripts']
    const unheadPackagePath = await (typeof unheadScriptsAlias === 'string'
      ? resolvePackageJSON(unheadScriptsAlias)
      : Promise.reject(new Error('No Unhead scripts alias')))
      .catch(() => resolvePackageJSON('@unhead/vue', {
        // Match the package instance imported by the built runtime. An app can
        // contain another Unhead version with different loader capabilities.
        from: [resolveModule('./runtime')],
      }))
      .catch(() => {
        // @unhead/vue is optional; unresolved installs use the local compatibility path.
        return null
      })
    const unheadPackage = unheadPackagePath
      ? await readPackageJSON(unheadPackagePath).catch(() => {
          // An unreadable optional peer cannot safely advertise loader support.
          return null
        })
      : null
    const unheadVersion = unheadPackage?.version
    const scriptsTypesExport = (unheadPackage?.exports as any)?.['./scripts']?.types
    const scriptsTypesPath = unheadPackagePath && typeof scriptsTypesExport === 'string'
      ? resolvePath_(dirname(unheadPackagePath), scriptsTypesExport)
      : null
    const unheadSourceLessScriptLoader = hasUnheadSourceLessScriptLoaderFile(scriptsTypesPath)
    if (unheadVersion?.startsWith('1')) {
      logger.error(`Nuxt Scripts requires Unhead >= 2, you are using v${unheadVersion}. Please run \`nuxi upgrade --clean\` to upgrade...`)
    }
    const scripts = await registry(resolvePath) as (RegistryScript & { _importRegistered?: boolean })[]

    // Normalize registry entries to [input, scriptOptions?] tuple form
    // Eliminates 4-shape polymorphism (true | 'mock' | object | array) for all downstream consumers
    if (config.registry) {
      const componentOnlyKeys = new Set(scripts.filter(s => !s.import).map(s => s.registryKey!))
      migrateDeprecatedRegistryKeys(config.registry as Record<string, any>, msg => logger.warn(msg))
      normalizeRegistryConfig(config.registry as Record<string, any>, msg => logger.warn(msg), componentOnlyKeys)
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
        // Include scriptOptions so composable instances inherit registry-level settings (e.g. bundle)
        if (scriptOptions && Object.keys(scriptOptions).length > 0) {
          base.scriptOptions = scriptOptions
        }
        registryWithDefaults[key] = base
      }

      nuxt.options.runtimeConfig.public.scripts = defu(
        nuxt.options.runtimeConfig.public.scripts || {},
        registryWithDefaults,
      )
    }

    // Surface env vars under `NUXT_PUBLIC_SCRIPTS_*` that won't be consumed:
    // wrong key (typo / marketing name), wrong field, or script not registered.
    validateScriptsEnvVars(
      scripts,
      new Set(Object.keys(config.registry || {}).filter(k => (config.registry as any)?.[k] !== false)),
      logger,
      Object.keys(config.globals || {}),
    )

    // Setup runtimeConfig for proxies and devtools.
    // Must run AFTER env var resolution above so the API key is populated.
    const googleMapsEnabled = config.googleStaticMapsProxy?.enabled || !!config.registry?.googleMaps
    nuxt.options.runtimeConfig['nuxt-scripts'] = {
      version: version!,
      // Private proxy config with API key (server-side only)
      googleStaticMapsProxy: googleMapsEnabled
        ? { apiKey: (nuxt.options.runtimeConfig.public.scripts as any)?.googleMaps?.apiKey }
        : undefined,
    } as any
    nuxt.options.runtimeConfig.public['nuxt-scripts'] = {
      // expose for devtools
      version: nuxt.options.dev ? version : undefined,
      prefix: config.prefix || '/_scripts',
      defaultScriptOptions: config.defaultScriptOptions as any,
      // Only expose enabled and cacheMaxAge to client, not apiKey
      googleStaticMapsProxy: googleMapsEnabled
        ? { enabled: true, cacheMaxAge: config.googleStaticMapsProxy?.cacheMaxAge ?? 3600 }
        : undefined,
    } as any

    // Build-time constants are replaced inline so internal capability choices
    // cannot be changed through public runtime config.
    const debugConst = JSON.stringify(!!config.debug)
    const unheadSourceLessConst = JSON.stringify(unheadSourceLessScriptLoader)
    nuxt.options.vite ||= {}
    nuxt.options.vite.define = {
      ...nuxt.options.vite.define,
      __NUXT_SCRIPTS_DEBUG__: debugConst,
      __NUXT_SCRIPTS_UNHEAD_SOURCELESS__: unheadSourceLessConst,
    }
    nuxt.options.nitro ||= {}
    nuxt.options.nitro.replace = {
      ...nuxt.options.nitro.replace,
      __NUXT_SCRIPTS_DEBUG__: debugConst,
      __NUXT_SCRIPTS_UNHEAD_SOURCELESS__: unheadSourceLessConst,
    }

    // Register the proxy handler for server targets. The handler rejects unknown
    // domains at runtime, so it's safe to register even when no scripts use proxy.
    const scriptsBase = config.prefix || '/_scripts'
    const proxyPrefix = `${scriptsBase}/p`
    const clientProxyPrefix = config.proxy?.origin ? new URL(proxyPrefix, config.proxy.origin).href : proxyPrefix
    const assetsPrefix = `${scriptsBase}/assets`
    const proxyConfigs: Partial<Record<RegistryScriptKey, ProxyConfig>> = {}

    // Static targets (nuxi generate, static presets) have no proxy server runtime.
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
        handler: await resolvePath('./runtime/server/vercel-insights-sink'),
      })
    }

    const composables = [
      'useScript',
      'useScriptEventPage',
      'useScriptProxyToken',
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
    })

    // Fix #613: Self-closing <Script*> tags break Nuxt's definePageMeta extraction.
    // Nuxt's SFC_SCRIPT_RE regex uses case-insensitive matching, so <ScriptFoo /> is
    // matched as a <script> opening tag. Without a closing </ScriptFoo>, the regex
    // consumes the real </script> closing tag, losing definePageMeta. Expanding
    // self-closing Script* tags to <ScriptFoo></ScriptFoo> provides the closing tag
    // that the regex needs to scope its match correctly.
    fixSelfClosingScriptComponents(nuxt)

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
    if (config.registry) {
      for (const [key, entry] of Object.entries(config.registry)) {
        if (!entry)
          continue
        const [input, scriptOptions] = entry as [Record<string, any>, any?]
        if (scriptOptions?.skipValidation)
          continue
        const script = scripts.find(s => s.registryKey === key)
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
            logger.warn(`[nuxt-scripts] registry.${key}: missing required field${missing.length > 1 ? 's' : ''} ${missing.map(f => `'${f}'`).join(', ')}. The script infrastructure is registered but will not function without ${missing.length > 1 ? 'them' : 'it'}.`)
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

    // Expose globals input via runtimeConfig so it can be overridden per
    // deployment via NUXT_PUBLIC_SCRIPTS_GLOBALS_<KEY>_<FIELD> env vars
    // without rebuilding. The codegen reads + Object.assigns these on plugin setup.
    // Must run in the main setup body — runtimeConfig is locked in before modules:done.
    if (Object.keys(config.globals || {}).length) {
      const globalsRuntime: Record<string, Record<string, any>> = {}
      for (const [k, c] of Object.entries(config.globals || {})) {
        let input: Record<string, any>
        if (typeof c === 'string')
          input = { src: c }
        else if (Array.isArray(c) && c.length === 2)
          input = typeof c[0] === 'string' ? { src: c[0] } : { ...c[0] }
        else if (typeof c === 'object' && c !== null)
          input = { ...(c as Record<string, any>) }
        else
          continue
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
      const { renderedScript } = setupPublicAssetStrategy(assetsPrefix)

      // Build scriptByKey once, shared across capabilities resolution and proxy setup
      const scriptByKey = new Map<string, RegistryScript>()
      for (const script of registryScripts) {
        if (script.registryKey)
          scriptByKey.set(script.registryKey, script)
      }

      // Resolve capabilities for each configured script and auto-detect partytown scripts
      const partytownScripts = new Set<string>()

      const proxyConfiguredScripts = new Map<RegistryScriptKey, RegistryScript>()
      const publicScripts = nuxt.options.runtimeConfig.public?.scripts as Record<string, any> | undefined
      const bundleRegistryConfig = { ...publicScripts }
      const registryKeys = Object.keys(config.registry || {}) as RegistryScriptKey[]
      for (const key of registryKeys) {
        const script = scriptByKey.get(key)
        const proxy = !isProxyDisabled(key, config.registry, nuxt.options.runtimeConfig)
        if (!script) {
          if (proxy)
            logger.warn(`Proxy mode: could not find registry script "${key}".`)
          continue
        }

        // Get per-script options from normalized [input, scriptOptions?] entries
        const entry = (config.registry as Record<string, any>)?.[key]
        const scriptOptions = entry?.[1] || {}
        const inputOptions = entry?.[0] || {}
        // Merge: scriptOptions takes priority over input-level overrides
        const mergedOverrides = { ...inputOptions, ...scriptOptions }

        const resolved = resolveCapabilities(script, { ...mergedOverrides, proxy })

        if (resolved.proxy)
          proxyConfiguredScripts.set(key, script)

        if (resolved.partytown) {
          partytownScripts.add(key)
          // Auto-configure @nuxtjs/partytown forwards
          const forwards = getPartytownForwards(script)
          if (forwards?.length && hasNuxtModule('@nuxtjs/partytown')) {
            const partytownConfig = (nuxt.options as any).partytown || {}
            const existingForwards = partytownConfig.forward || []
            const newForwards = [...new Set([...existingForwards, ...forwards])]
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
      // plugin, auto-injected endpoints, URL signing) so collection requests keep
      // their original third-party URLs and work on static hosting.
      if (proxyConfiguredScripts.size && !staticProxyTarget) {
        const builtConfigs = buildProxyConfigsFromRegistry(registryScripts, scriptByKey)

        const domainPrivacy: Record<string, ProxyPrivacyInput> = {}
        const plausibleDomains = new Set<string>()
        const unsupportedScripts: string[] = []
        const devtoolsScripts: ProxyDevtoolsScript[] = []

        for (const [key, script] of proxyConfiguredScripts) {
          const configKey = (typeof script.proxy === 'string' ? script.proxy : key) as RegistryScriptKey
          const proxyConfig = builtConfigs[key]
          if (!proxyConfig) {
            unsupportedScripts.push(key)
            continue
          }
          proxyConfigs[key] = proxyConfig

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
            if (configKey === 'plausibleAnalytics')
              plausibleDomains.add(domain)
          }

          if (proxyConfig.autoInject && config.registry) {
            // Keep generated client endpoints out of SDK download options.
            if (runtimeEntry)
              bundleRegistryConfig[key] = { ...runtimeEntry }
            applyAutoInject(config.registry, nuxt.options.runtimeConfig, clientProxyPrefix, key, proxyConfig.autoInject, proxyAlias)
          }

          if (nuxt.options.dev)
            devtoolsScripts.push(buildDevtoolsEntry(key, script, configKey, proxyConfig))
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
        if (proxyConfigs.googleAnalytics) {
          nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
            { proxyEndpoints: { googleAnalytics: aliasProxyValue(`${clientProxyPrefix}/www.google-analytics.com`, clientProxyPrefix, proxyAlias) } },
            nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
          ) as any
        }

        const proxiedDomains = Object.keys(domainPrivacy)
        if (proxiedDomains.length) {
          addServerHandler({ route: `${proxyPrefix}/**`, handler: await resolvePath('./runtime/server/proxy-handler') })
          addPluginTemplate({
            filename: 'nuxt-scripts-intercept.client.mjs',
            getContents() { return generateInterceptPluginContents(clientProxyPrefix, { testMode: !!nuxt.options.test, domainAliases, proxiedDomains }) },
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

        const privacyLabel = config.privacy === undefined ? 'per-script' : typeof config.privacy === 'boolean' ? (config.privacy ? 'anonymize' : 'passthrough') : 'custom'

        if (proxiedDomains.length && nuxt.options.dev) {
          logger.success(`Proxy mode enabled for ${Object.keys(proxyConfigs).length} script(s), ${proxiedDomains.length} domain(s) proxied (privacy: ${privacyLabel})`)
        }

        // Expose devtools data
        if (nuxt.options.dev) {
          nuxt.options.runtimeConfig.public['nuxt-scripts-devtools'] = buildDevtoolsData(proxyPrefix, privacyLabel, devtoolsScripts, aliasToDomain) as any
        }

        // Auto-configure Partytown resolveUrl for proxy
        if (proxiedDomains.length && partytownScripts.size && hasNuxtModule('@nuxtjs/partytown')) {
          const partytownConfig = (nuxt.options as any).partytown || {}
          if (!partytownConfig.resolveUrl) {
            partytownConfig.resolveUrl = generatePartytownResolveUrl(clientProxyPrefix, domainAliases, proxiedDomains)
            ;(nuxt.options as any).partytown = partytownConfig
            logger.info('[partytown] Auto-configured resolveUrl for proxy')
          }
          else {
            logger.warn('[partytown] Custom resolveUrl already set. Add proxy rules to your resolveUrl manually.')
          }
        }
      }
      else if (proxyConfiguredScripts.size) {
        logger.warn(
          `[nuxt-scripts] Static output detected (nuxi generate or a static Nitro preset); the scripts proxy requires a server runtime.\n`
          + `Proxying, its privacy anonymization, and proxy URL signing are disabled for: ${[...proxyConfiguredScripts.keys()].join(', ')}. Scripts still bundle, and their requests go directly to their third-party origins.\n`
          + `Deploy the Nuxt server output (nuxt build) to enable proxying.`,
        )
      }

      const moduleInstallPromises: Map<string, () => Promise<boolean> | undefined> = new Map()

      addBuildPlugin(NuxtScriptsCheckScripts(), {
        dev: true,
      })
      addBuildPlugin(NuxtScriptBundleTransformer({
        nuxt,
        scripts: registryScriptsWithImport,
        registryConfig: bundleRegistryConfig,
        proxyConfigs,
        proxyPrefix: clientProxyPrefix,
        domainAliases,
        partytownScripts,
        moduleDetected(module) {
          if (nuxt.options.dev && module !== '@nuxt/scripts' && !moduleInstallPromises.has(module) && !hasNuxtModule(module))
            moduleInstallPromises.set(module, () => installNuxtModule(module))
        },
        assetsBaseURL: assetsPrefix,
        fallbackOnSrcOnBundleFail: config.assets?.fallbackOnSrcOnBundleFail,
        fetchOptions: config.assets?.fetchOptions,
        cacheMaxAge: config.assets?.cacheMaxAge,
        integrity: config.assets?.integrity,
        renderedScript,
      }))

      nuxt.hooks.hook('build:done', async () => {
        const initPromise = [...moduleInstallPromises.values()]
        for (const p of initPromise)
          await p?.()
      })
    })

    // Register server handlers for enabled registry scripts
    const scriptsPrefix = config.prefix || '/_scripts'
    const enabledEndpoints: Record<string, boolean> = {}
    let anyHandlerRequiresSigning = false
    for (const script of scripts) {
      if (!script.serverHandlers?.length || !script.registryKey)
        continue

      // googleMaps uses googleStaticMapsProxy config for backward compat
      const isEnabled = script.registryKey === 'googleMaps'
        ? config.googleStaticMapsProxy?.enabled || config.registry?.googleMaps
        : config.registry?.[script.registryKey as keyof typeof config.registry]

      if (!isEnabled)
        continue

      enabledEndpoints[script.registryKey] = true
      for (const handler of script.serverHandlers) {
        const resolvedRoute = handler.route.replace('/_scripts', scriptsPrefix)
        addServerHandler({
          route: resolvedRoute,
          handler: handler.handler,
          middleware: handler.middleware,
        })
        if (handler.requiresSigning)
          anyHandlerRequiresSigning = true
      }

      // Script-specific runtimeConfig setup
      if (script.registryKey === 'gravatar') {
        // After normalization, all entries are [input, scriptOptions?]
        const gravatarConfig = (config.registry?.gravatar as any[])?.[0] || {}
        nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
          { gravatarProxy: { cacheMaxAge: gravatarConfig.cacheMaxAge ?? 3600 } },
          nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
        ) as any
      }
      if (script.registryKey === 'googleMaps') {
        nuxt.options.runtimeConfig['nuxt-scripts'] = defu(
          { googleMapsGeocodeProxy: { apiKey: (nuxt.options.runtimeConfig.public.scripts as any)?.googleMaps?.apiKey } },
          nuxt.options.runtimeConfig['nuxt-scripts'] as any,
        ) as any
      }
    }

    // Nitro's default memory storage has no eviction policy. Every proxy and
    // embed cache shares this bounded mount, including proxy-only registries
    // without dedicated server handlers. Preserve application-supplied mounts.
    const cacheDriver = await resolvePath('./runtime/server/utils/lru-cache-driver')
    if (getNitroVersion(nuxt) === 3) {
      // nitro v3 merges `kv` from `nitro.config.ts` under the inline Nuxt config, so a mount
      // set here would replace an application's; the resolved options are read at build time
      nuxt.hook('nitro:init', (nitro) => {
        ensureNuxtScriptsCacheStorage(nitro.options as any, cacheDriver, 3)
      })
    }
    else {
      ensureNuxtScriptsCacheStorage(nuxt.options.nitro as any, cacheDriver)
    }

    // Publish enabled endpoints to client for component opt-in checks
    nuxt.options.runtimeConfig.public['nuxt-scripts'] = defu(
      { endpoints: enabledEndpoints },
      nuxt.options.runtimeConfig.public['nuxt-scripts'] as any,
    ) as any

    // Signing requires a server runtime to verify HMACs. Skip setup entirely
    // for SPA mode or static output where no Nitro server exists at runtime.
    const isSpa = nuxt.options.ssr === false

    // Proxy security explicitly disabled: skip secret resolution and the page
    // token plugin. `withSigning` passes requests through unverified.
    if (config.security === false) {
      if (anyHandlerRequiresSigning && !nuxt.options.dev) {
        logger.info('[security] Proxy security disabled via `security: false`. Proxy endpoints will pass requests through without signature verification.')
      }
    }
    else if (anyHandlerRequiresSigning && (isSpa || staticProxyTarget)) {
      logger.warn(
        `[security] URL signing requires a server runtime${staticProxyTarget ? ' (static output)' : ' (ssr: false)'}.`
        + '\n  Proxy endpoints will work without signature verification.'
        + '\n  To enable signing, deploy with a server-rendered target or configure platform-level rewrites.',
      )
    }
    // Resolve the HMAC signing secret only when at least one handler needs it
    // and a server runtime can actually verify signatures.
    else if (anyHandlerRequiresSigning) {
      const proxySecretResolved = await resolveProxySecret(
        nuxt.options.rootDir,
        !!nuxt.options.dev,
        config.security?.secret,
        config.security?.autoGenerateSecret !== false,
      )
      if (proxySecretResolved?.source === 'dotenv-generated')
        logger.info(`[security] Generated ${PROXY_SECRET_ENV_KEY} in .env for signed proxy URLs.`)
      else if (proxySecretResolved?.source === 'memory-generated')
        logger.warn(`[security] Generated an in-memory ${PROXY_SECRET_ENV_KEY} (could not write .env). Signed URLs will break across restarts.`)

      if (proxySecretResolved?.secret) {
        const scriptsRuntime = nuxt.options.runtimeConfig['nuxt-scripts'] as Record<string, unknown>
        scriptsRuntime.proxySecret = proxySecretResolved.secret
        if (config.security?.pageTokenMaxAge !== undefined)
          scriptsRuntime.pageTokenMaxAge = config.security.pageTokenMaxAge
        // Emit a per-request page token during SSR so client-driven proxy
        // calls (reactive fetches, dynamic image helpers) authenticate via
        // `_pt` + `_ts` without needing each URL to be HMAC-signed up front.
        addPlugin({
          src: await resolvePath('./runtime/plugins/proxy-token.server'),
          mode: 'server',
        })
      }
      else if (!nuxt.options.dev) {
        logger.warn(
          `[security] ${PROXY_SECRET_ENV_KEY} is not set. Proxy endpoints will pass requests through without signature verification.\n`
          + '  Generate one with: npx @nuxt/scripts generate-secret\n'
          + `  Then set the env var: ${PROXY_SECRET_ENV_KEY}=<secret>`,
        )
      }
    }
  },
})

export default nuxtModule
