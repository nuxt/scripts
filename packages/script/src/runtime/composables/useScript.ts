import type { UseScriptInput, UseScriptOptions, VueScriptInstance, VueScriptScope } from '@unhead/vue/scripts'
import type { ScriptInstance } from 'unhead/scripts'
import type { NuxtDevToolsNetworkRequest, NuxtDevToolsScriptInstance, NuxtUseScriptOptions, UseFunctionType, UseScriptContext } from '../types'
import type { ServerScriptStatuses } from '../utils/hydration-status'
import { useScript as _useScript } from '@unhead/vue/scripts'
import { defu } from 'defu'
import { injectHead, onNuxtReady, useHead, useNuxtApp, useRuntimeConfig } from 'nuxt/app'
import { useScript as useUnheadScript } from 'unhead/scripts'
import { getCurrentInstance, markRaw, onMounted, onUnmounted, ref } from 'vue'
import { resolveTrigger } from '#build/nuxt-scripts-trigger-resolver'
import { debugEnabled } from '../debug'
import { logger } from '../logger'
import { createAbortError } from '../utils/abortable-promise'
import { getConsentLoadTrigger, isConsentTrigger } from '../utils/consent-trigger'
import { createHydrationStatus, SCRIPT_STATUS_PAYLOAD_KEY } from '../utils/hydration-status'

type NuxtScriptsApp = ReturnType<typeof useNuxtApp> & {
  $scripts: Record<string, UseScriptContext<any> | undefined>
  _scripts: Record<string, NuxtDevToolsScriptInstance>
}

const DEVTOOLS_EVENT_LIMIT = 250
const DEVTOOLS_NETWORK_REQUEST_LIMIT = 500
const NUXT_SCRIPT_CONTROLLER = Symbol('nuxt-scripts:controller')

function pushBounded<T>(items: T[], item: T, limit: number): void {
  items.push(item)
  if (items.length > limit)
    items.splice(0, items.length - limit)
}

/**
 * Devtools network tracking utilities.
 * All functions below are only called inside `import.meta.dev` guards,
 * so bundlers eliminate them (and their closures) in production builds.
 */

function resolveProxyPrefix(): string {
  const devtoolsConfig = useRuntimeConfig().public['nuxt-scripts-devtools'] as any
  return devtoolsConfig?.proxyPrefix || '/_scripts/p'
}

function toNetworkRequest(entry: PerformanceResourceTiming, proxyPrefix: string): NuxtDevToolsNetworkRequest {
  const isProxied = entry.name.includes(`${proxyPrefix}/`)
  return {
    url: entry.name,
    startTime: entry.startTime,
    duration: entry.duration,
    transferSize: entry.transferSize,
    encodedBodySize: entry.encodedBodySize,
    decodedBodySize: entry.decodedBodySize,
    initiatorType: entry.initiatorType,
    dns: entry.domainLookupEnd - entry.domainLookupStart,
    connect: entry.connectEnd - entry.connectStart,
    ssl: entry.secureConnectionStart > 0
      ? entry.connectEnd - entry.secureConnectionStart
      : 0,
    ttfb: entry.responseStart - entry.requestStart,
    download: entry.responseEnd - entry.responseStart,
    isProxied,
  }
}

function createDomainMatcher(domains: Set<string>, proxyPrefix: string, scriptSrc: string | undefined) {
  const localHostname = window.location.hostname
  // alias → real domain, so aliased proxy paths (/_scripts/p/<alias>/...) still attribute
  const aliasToDomain = (useRuntimeConfig().public['nuxt-scripts-devtools'] as any)?.aliasToDomain || {}
  const scriptUrl = (() => {
    if (!scriptSrc)
      return ''
    try {
      return new URL(scriptSrc, window.location.origin).href
    }
    catch { return '' }
  })()
  return function matchesScript(entry: PerformanceResourceTiming): boolean {
    try {
      const entryUrl = new URL(entry.name, window.location.origin)
      // Always match the script's own request, regardless of origin
      if (scriptUrl && entryUrl.href === scriptUrl)
        return true
      // Skip same-origin hostname matching to avoid capturing unrelated
      // same-origin requests (API calls, images, HMR, etc.)
      if (entryUrl.hostname !== localHostname && domains.has(entryUrl.hostname))
        return true
      // match proxied paths: <proxyPrefix>/<domain>/...
      const proxyPath = `${proxyPrefix}/`
      const proxyIdx = entryUrl.pathname.indexOf(proxyPath)
      if (proxyIdx !== -1) {
        const afterPrefix = entryUrl.pathname.slice(proxyIdx + proxyPath.length)
        const proxySegment = afterPrefix.split('/')[0]
        const proxyDomain = proxySegment
          ? (aliasToDomain[proxySegment] || proxySegment)
          : undefined
        if (proxyDomain && domains.has(proxyDomain))
          return true
      }
    }
    catch {
      // Malformed PerformanceResourceTiming URLs cannot match this script.
    }
    return false
  }
}

function observeNetworkRequests(
  payload: NuxtDevToolsScriptInstance,
  domains: Set<string>,
  onUpdate: () => void,
  scriptSrc?: string,
): () => void {
  if (typeof PerformanceObserver === 'undefined')
    return () => {}

  const proxyPrefix = resolveProxyPrefix()
  const matchesScript = createDomainMatcher(domains, proxyPrefix, scriptSrc)
  const seen = new Set<string>()
  const seenOrder: string[] = []

  function entryKey(entry: PerformanceResourceTiming): string {
    return `${entry.name}@${entry.startTime}`
  }

  function processEntry(entry: PerformanceResourceTiming): boolean {
    const key = entryKey(entry)
    if (seen.has(key))
      return false
    if (!matchesScript(entry))
      return false
    seen.add(key)
    seenOrder.push(key)
    if (seenOrder.length > DEVTOOLS_NETWORK_REQUEST_LIMIT) {
      const oldest = seenOrder.shift()
      if (oldest)
        seen.delete(oldest)
    }
    pushBounded(payload.networkRequests, toNetworkRequest(entry, proxyPrefix), DEVTOOLS_NETWORK_REQUEST_LIMIT)
    return true
  }

  for (const entry of performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    processEntry(entry)

  const observer = new PerformanceObserver((list) => {
    let added = false
    for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
      if (processEntry(entry))
        added = true
    }
    if (added)
      onUpdate()
  })
  observer.observe({ type: 'resource', buffered: false })

  return () => observer.disconnect()
}

/**
 * Extract a non-local hostname from a script src, or empty string.
 * Skips same-origin hostnames so they don't match all local resources.
 */
function extractExternalHostname(src: string | undefined): string {
  if (!src)
    return ''
  try {
    const hostname = new URL(src, window.location.origin).hostname
    return hostname === window.location.hostname
      ? ''
      : hostname
  }
  catch { return '' }
}

function ensureScripts(nuxtApp: NuxtScriptsApp) {
  // When registry scripts are configured, the plugin provides $scripts via Nuxt's
  // provide() which creates a getter-only property. We must not reassign it.
  // When no plugin provides it, we need to initialize it ourselves.
  if (!nuxtApp.$scripts) {
    nuxtApp.$scripts = {}
  }
}

function useNuxtScriptRuntimeConfig() {
  return useRuntimeConfig().public['nuxt-scripts'] as {
    defaultScriptOptions: NuxtUseScriptOptions
  }
}

export function resolveScriptKey(input: any): string {
  return input.key || input.src || (typeof input.innerHTML === 'string'
    ? input.innerHTML
    : '')
}

export function useScript<T extends Record<symbol | string, any> = Record<symbol | string, any>>(input: UseScriptInput, options?: NuxtUseScriptOptions<T>): UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>> {
  const explicitTrigger = options?.trigger
  const explicitWarmupStrategy = options?.warmupStrategy
  input = typeof input === 'string'
    ? { src: input }
    : input
  options = defu(options, useNuxtScriptRuntimeConfig()?.defaultScriptOptions) as NuxtUseScriptOptions<T>
  if (!import.meta.client && options.use) {
    options.use = (() => undefined) as typeof options.use
  }

  // Partytown quick-path: use useHead for SSR rendering
  // Partytown needs scripts in initial HTML with type="text/partytown"
  if (options.partytown) {
    const src = input.src
    if (!src) {
      throw new Error('useScript with partytown requires a src')
    }
    useHead({
      script: [
        { src, type: 'text/partytown' as 'text/javascript' },
      ],
    })
    const nuxtApp = useNuxtApp() as NuxtScriptsApp
    ensureScripts(nuxtApp)
    const existing = nuxtApp.$scripts[src]
    if (existing)
      return existing as UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>

    const status = ref('loaded')
    const lifecycleController = new AbortController()
    let disconnectObserver = () => {}
    let stopAppUnmountHook = () => {}
    let cleaned = false
    let stub: UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
    const cleanup = () => {
      if (cleaned)
        return
      cleaned = true
      lifecycleController.abort()
      disconnectObserver()
      stopAppUnmountHook()
      if (nuxtApp.$scripts[src] === stub)
        delete nuxtApp.$scripts[src]
      if (import.meta.dev && import.meta.client && nuxtApp._scripts?.[src]) {
        delete nuxtApp._scripts[src]
        nuxtApp.hooks.callHook('scripts:updated' as any, { scripts: nuxtApp._scripts })
      }
    }
    stub = {
      id: src,
      status,
      signal: lifecycleController.signal,
      dispose: () => {},
      load: () => Promise.resolve({} as T),
      remove: () => {
        cleanup()
        return false
      },
      entry: undefined,
    } as any as UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
    Object.defineProperty(stub, 'script', {
      configurable: true,
      enumerable: true,
      get: () => stub,
    })
    nuxtApp.$scripts[src] = stub

    // Partytown devtools: partytown routes requests through the first-party proxy
    // (same-origin), so they appear in the main thread's Performance API
    if (import.meta.dev && import.meta.client) {
      nuxtApp._scripts = nuxtApp._scripts || {}
      const scriptHostname = extractExternalHostname(src)
      const domains = new Set<string>([
        ...(scriptHostname
          ? [scriptHostname]
          : []),
        ...(options.devtools?.domains || []),
      ])
      const payload: NuxtDevToolsScriptInstance = {
        ...options.devtools,
        src,
        $script: stub as any,
        events: [
          {
            type: 'status',
            status: 'loaded',
            at: Date.now(),
          },
        ],
        networkRequests: [],
      }

      function syncScripts() {
        if (cleaned)
          return
        nuxtApp._scripts[src] = payload
        nuxtApp.hooks.callHook('scripts:updated' as any, { scripts: nuxtApp._scripts })
      }

      disconnectObserver = observeNetworkRequests(payload, domains, syncScripts, src)
      syncScripts()
    }

    stopAppUnmountHook = nuxtApp.hooks.hook('app:unmount' as any, cleanup)

    return stub
  }

  // Warn about unsupported bundling for dynamic sources (internal value set by transform)
  if (import.meta.dev && (options.bundle as any) === 'unsupported') {
    console.warn('[Nuxt Scripts] Bundling is not supported for dynamic script sources. Static URLs are required for bundling.')
    // Reset to false to prevent any unexpected behavior
    options.bundle = false
  }

  // Handle trigger objects (idleTimeout, interaction)
  if (options.trigger && typeof options.trigger === 'object' && !('then' in options.trigger)) {
    const resolved = resolveTrigger(options.trigger)
    if (resolved) {
      options.trigger = resolved
    }
  }

  // browser hint optimizations
  const nuxtApp = useNuxtApp() as NuxtScriptsApp
  const id = String(resolveScriptKey(input))
  options.head = options.head || injectHead() as NonNullable<typeof options.head>
  if (!options.head) {
    throw new Error('useScript() has been called without Nuxt context.')
  }
  const headHooks = options.head.hooks!
  ensureScripts(nuxtApp)
  const exists = !!(nuxtApp.$scripts as Record<string, any>)?.[id]
  // Implicit consumers observe the existing resource without adding a loading condition.
  if (exists && explicitTrigger === undefined)
    options.trigger = 'manual'

  // A global warmup hint would contact the third party before consent or a manual load.
  // Check before dev validation can replace the trigger with a pending promise.
  if (explicitWarmupStrategy === undefined && (options.trigger === 'manual' || isConsentTrigger(options.trigger)))
    options.warmupStrategy = undefined

  const err = options._validate?.()
  if (import.meta.dev && import.meta.client && err) {
    // never resolves
    options.trigger = new Promise(() => {})
    if (!exists) {
      let out = `Skipping script \`${id}\` due to invalid options:\n`
      for (const e of err.issues) {
        out += (`  ${e.message}\n`)
      }
      logger.info(out)
    }
  }
  else if (options.trigger === 'onNuxtReady' || options.trigger === 'client') {
    // `false` is a valid value to disable warmup (#826)
    if (options.warmupStrategy === undefined) {
      options.warmupStrategy = 'preload'
    }
    if (options.trigger === 'onNuxtReady') {
      options.trigger = onNuxtReady
    }
  }

  // Unhead loads a promise trigger a few microtasks after it settles, too late to see a revoke.
  // A consent trigger loads through its own gate instead, which checks consent at the load.
  const unheadOptions = { ...options, trigger: getConsentLoadTrigger(options.trigger) || options.trigger, scope: true as const }
  const existingScript = nuxtApp.$scripts[id]?.script
  // Reloaded scripts use a unique Unhead key so the browser executes their
  // replacement element. Route later consumers to that current resource while
  // keeping Nuxt's stable public registry key.
  const unheadInput = existingScript && existingScript.id !== id
    ? { ...input, key: existingScript.id }
    : input
  const instance = _useScript<T>(unheadInput, unheadOptions as UseScriptOptions<T> & { scope: true }) as VueScriptScope<UseFunctionType<NuxtUseScriptOptions<T>, T>>
  const sharedInstance = instance.script as ScriptInstance<UseFunctionType<NuxtUseScriptOptions<T>, T>> & {
    [NUXT_SCRIPT_CONTROLLER]?: UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
    reload?: () => Promise<T>
    toJSON?: () => { id: string, status: string }
  }
  markRaw(instance as any)
  // Every caller receives its own Unhead consumer scope. The shared resource is
  // decorated once and the app registry retains a separate, component-free facade.
  if (sharedInstance[NUXT_SCRIPT_CONTROLLER])
    return instance as UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>

  const ownerInstance = getCurrentInstance()
  // A lazily hydrated component (e.g. `hydrate-on-visible`) hydrates after the
  // app suspense resolved. Nuxt no longer reports the app as hydrating, but the
  // component still compares its own server HTML, which Vue attached to the
  // vnode before mounting it.
  const isHydratingServerRender = import.meta.client
    && nuxtApp.payload.serverRendered
    && (nuxtApp.isHydrating || (ownerInstance != null && ownerInstance.vnode.el != null))

  if (isHydratingServerRender) {
    // A client trigger changes the live status during setup, before hydration
    // compares the DOM. Render the server status until hydration ends. The
    // trigger and the loader still run now, so load timing is unchanged.
    const serverStatuses = nuxtApp.payload[SCRIPT_STATUS_PAYLOAD_KEY] as ServerScriptStatuses | undefined
    const hydrationStatus = createHydrationStatus(sharedInstance.status, serverStatuses?.[id] || 'awaitingLoad')
    // Unhead's Vue wrapper reads `_statusRef` on every `status` access and writes each update to it.
    ;(sharedInstance as { _statusRef?: unknown })._statusRef = hydrationStatus.status
    if (nuxtApp.isHydrating) {
      nuxtApp.hooks.hookOnce('app:suspense:resolve', hydrationStatus.release)
    }
    else if (ownerInstance) {
      // Late hydration has no suspense resolve left to wait for. The
      // component's own hydration ends when its `mounted` hook runs.
      onMounted(hydrationStatus.release)
      // A component can unmount before it mounts. Without this the hold would
      // stick to the shared status forever.
      onUnmounted(hydrationStatus.release)
    }
  }

  const publicStatus = instance.status
  let currentScript = sharedInstance as ScriptInstance<any>
  const appInstance = Object.create(sharedInstance) as UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
  Object.defineProperties(appInstance, {
    status: { configurable: true, enumerable: true, value: publicStatus },
    script: {
      configurable: true,
      enumerable: true,
      get: () => currentScript,
    },
    signal: {
      configurable: true,
      enumerable: true,
      get: () => currentScript.signal,
    },
    dispose: {
      configurable: true,
      enumerable: true,
      value: () => {},
    },
  })
  sharedInstance[NUXT_SCRIPT_CONTROLLER] = appInstance
  markRaw(appInstance as any)
  sharedInstance.toJSON = () => ({ id: sharedInstance.id, status: publicStatus.value })

  const cleanupFns = new Set<() => void>()
  let cleaned = false
  let stopStatusSync = () => {}
  const addCleanup = (cleanup: () => void) => {
    if (cleaned)
      cleanup()
    else
      cleanupFns.add(cleanup)
  }
  const cleanupInstance = () => {
    if (cleaned)
      return
    cleaned = true
    for (const cleanup of cleanupFns)
      cleanup()
    cleanupFns.clear()
    if (nuxtApp.$scripts[id] === appInstance)
      delete nuxtApp.$scripts[id]
    if (import.meta.dev && import.meta.client && nuxtApp._scripts?.[sharedInstance.id]) {
      delete nuxtApp._scripts[sharedInstance.id]
      nuxtApp.hooks.callHook('scripts:updated' as any, { scripts: nuxtApp._scripts })
    }
  }

  let currentRemove = sharedInstance.remove
  let currentLoad = sharedInstance.load
  let reloadPromise: Promise<T> | undefined
  addCleanup(() => stopStatusSync())
  sharedInstance.remove = () => {
    const result = currentRemove()
    sharedInstance.entry = currentScript.entry
    cleanupInstance()
    return result
  }
  sharedInstance.load = async () => {
    if (err) {
      return Promise.reject(err)
    }
    return currentLoad()
  }
  // Add reload method for scripts that need to re-execute (e.g., DOM-scanning scripts)
  sharedInstance.reload = () => {
    if (err)
      return Promise.reject(err)
    if (cleaned)
      return Promise.reject(createAbortError('Cannot reload a removed script'))
    if (reloadPromise)
      return reloadPromise

    reloadPromise = (async () => {
      // Remove only the current Unhead resource. App-owned hooks and the public
      // facade remain live while the replacement script is registered.
      currentRemove()
      const reloadInput = { ...input, key: `${id}-${Date.now()}` }
      const reloadOptions = { ...options, scope: false, trigger: 'client' }
      const reloaded = useUnheadScript(
        options.head as any,
        reloadInput as any,
        reloadOptions as any,
      ) as typeof sharedInstance
      currentScript = reloaded
      currentRemove = reloaded.remove
      currentLoad = reloaded.load
      // The replacement becomes the shared Nuxt-owned resource. Transfer the
      // decorated methods and controller marker so later consumer scopes reuse
      // this lifecycle instead of installing a second set of app hooks.
      reloaded.remove = sharedInstance.remove
      reloaded.load = sharedInstance.load
      reloaded.reload = sharedInstance.reload
      reloaded.toJSON = sharedInstance.toJSON
      reloaded[NUXT_SCRIPT_CONTROLLER] = appInstance
      sharedInstance.entry = reloaded.entry
      publicStatus.value = reloaded.status
      stopStatusSync()
      stopStatusSync = headHooks.hook('script:updated', ({ script }) => {
        if (script === reloaded)
          publicStatus.value = script.status
      })
      return await currentLoad()
    })().finally(() => {
      reloadPromise = undefined
    })
    return reloadPromise
  }
  nuxtApp.$scripts[id] = appInstance

  if (import.meta.server) {
    // The client hydrates against the status the server rendered.
    const recordServerStatus = () => {
      if (sharedInstance.status === 'awaitingLoad')
        return
      const statuses = (nuxtApp.payload[SCRIPT_STATUS_PAYLOAD_KEY] ||= {}) as ServerScriptStatuses
      statuses[id] = sharedInstance.status
    }
    recordServerStatus()
    addCleanup(headHooks.hook('script:updated', ({ script }) => {
      if (script === sharedInstance)
        recordServerStatus()
    }))
  }

  addCleanup(nuxtApp.hooks.hook('app:unmount' as any, () => {
    sharedInstance.remove()
  }))

  // Debug logging: emit a structured log per script lifecycle event when debug
  // is enabled at build-time (or in dev). Tagged with registryKey when present
  // (e.g. `googleTagManager`), else the script id (src/key).
  if (import.meta.client && debugEnabled) {
    const registryKey = options?.devtools?.registryKey as string | undefined
    const src = (input as any)?.src
    const trigger = options?.trigger
    const loadedFrom = options?.devtools?.loadedFrom as string | undefined
    const ctx = {
      id: sharedInstance.id,
      ...(registryKey
        ? { registryKey }
        : {}),
      ...(src
        ? { src }
        : {}),
      ...(loadedFrom
        ? { loadedFrom }
        : {}),
    }
    const log = logger.withTag(registryKey || sharedInstance.id)
    const t0 = performance.now()
    let tLoadStart = 0
    log.debug('registered', {
      ...ctx,
      trigger: typeof trigger === 'object'
        ? (trigger instanceof Promise
            ? 'promise'
            : JSON.stringify(trigger))
        : trigger,
    })
    addCleanup(headHooks.hook('script:updated', (entry) => {
      if (entry.script !== currentScript)
        return
      const status = entry.script.status
      const elapsed = Math.round(performance.now() - t0)
      if (status === 'loading')
        tLoadStart = performance.now()
      const payload: Record<string, any> = { ...ctx, status, elapsedMs: elapsed }
      if (status === 'loaded' && tLoadStart)
        payload.loadMs = Math.round(performance.now() - tLoadStart)
      const fn = status === 'error'
        ? log.warn
        : log.debug
      fn(`status: ${status}`, payload)
    }))
    const _origLoad = sharedInstance.load
    sharedInstance.load = () => {
      log.debug('load() called', ctx)
      return _origLoad()
    }
    const _origRemove = sharedInstance.remove
    sharedInstance.remove = () => {
      log.debug('remove() called', ctx)
      return _origRemove()
    }
    const _origReload = sharedInstance.reload
    sharedInstance.reload = async () => {
      log.debug('reload() called', ctx)
      return _origReload!()
    }
  }

  // used for devtools integration
  if (import.meta.dev && import.meta.client) {
    // sync scripts to nuxtApp with debug details
    const payload: NuxtDevToolsScriptInstance = {
      ...options.devtools,
      src: input.src,
      $script: null as any as VueScriptInstance<T>,
      events: [],
      networkRequests: [],
    }
    nuxtApp._scripts = nuxtApp._scripts! || {}

    function syncScripts() {
      if (cleaned)
        return
      nuxtApp._scripts[sharedInstance.id] = payload
      nuxtApp.hooks.callHook('scripts:updated' as any, { scripts: nuxtApp._scripts })
    }

    if (!nuxtApp._scripts[sharedInstance.id]) {
      addCleanup(headHooks.hook('script:updated', (ctx) => {
        if (ctx.script !== currentScript)
          return
        // convert the status to a timestamp
        pushBounded(payload.events, {
          type: 'status',
          status: ctx.script.status,
          at: Date.now(),
        }, DEVTOOLS_EVENT_LIMIT)
        payload.$script = appInstance
        syncScripts()
      }))
      payload.$script = appInstance
      if (err) {
        pushBounded(payload.events, {
          type: 'status',
          status: 'validation-failed',
          args: err,
          at: Date.now(),
        }, DEVTOOLS_EVENT_LIMIT)
      }
      pushBounded(payload.events, {
        type: 'status',
        status: 'awaitingLoad',
        trigger: options?.trigger,
        at: Date.now(),
      }, DEVTOOLS_EVENT_LIMIT)

      // Network request tracking via Resource Timing API
      const scriptHostname = extractExternalHostname(input.src)
      const domains = new Set<string>([
        ...(scriptHostname
          ? [scriptHostname]
          : []),
        ...(options.devtools?.domains || []),
      ])
      let disconnectObserver = observeNetworkRequests(payload, domains, syncScripts, input.src)
      addCleanup(() => disconnectObserver())
      // Clean up observer when script is removed, but keep it alive across reload()
      const _origReload = sharedInstance.reload
      sharedInstance.reload = async () => {
        // Disconnect before reload, reconnect after so new network entries are tracked
        disconnectObserver()
        try {
          return await _origReload!()
        }
        finally {
          if (!cleaned)
            disconnectObserver = observeNetworkRequests(payload, domains, syncScripts, input.src)
        }
      }

      syncScripts()
    }
  }
  return instance as any as UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
}
