import { defineNuxtPlugin, useNuxtApp, useRuntimeConfig } from 'nuxt/app'

/**
 * Dev-only client plugin that bridges script state to the standalone devtools API.
 * When `_standaloneDevtools` is enabled, this plugin listens for `scripts:updated`
 * and POSTs a serializable snapshot of script state to `/__nuxt-scripts-api/state`.
 * Also syncs the current route path so standalone devtools can show which page the user is on.
 */
export default defineNuxtPlugin(() => {
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const version = (config.public['nuxt-scripts'] as any)?.version
  const firstPartyData = (config.public['nuxt-scripts-devtools'] as any) || null

  let lastScripts: Record<string, any> = {}
  let disposed = false
  let requestController: AbortController | undefined

  function pushState(scripts?: Record<string, any>) {
    if (disposed)
      return
    if (scripts)
      lastScripts = scripts
    const route = nuxtApp.$router?.currentRoute?.value
    // Don't report the devtools UI route as the user's current page
    if (route?.path?.startsWith('/__nuxt-scripts'))
      return
    requestController?.abort()
    const controller = new AbortController()
    requestController = controller
    fetch('/__nuxt-scripts-api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        scripts: serializeScripts(lastScripts),
        version,
        firstPartyData,
        route: route
          ? { path: route.path, fullPath: route.fullPath, query: route.query }
          : null,
      }),
    }).catch((error) => {
      if (import.meta.dev && error?.name !== 'AbortError')
        console.warn('[nuxt-scripts] Failed to sync standalone devtools state:', error)
    }).finally(() => {
      if (requestController === controller)
        requestController = undefined
    })
  }

  const stopScriptsHook = nuxtApp.hooks.hook('scripts:updated' as any, (ctx: { scripts: Record<string, any> }) => {
    pushState(ctx.scripts)
  })

  // Sync route changes
  const stopRouterHook = nuxtApp.$router?.afterEach(() => {
    pushState()
  })

  let stopUnmountHook = () => {}
  const cleanup = () => {
    if (disposed)
      return
    disposed = true
    requestController?.abort()
    requestController = undefined
    lastScripts = {}
    stopScriptsHook()
    stopRouterHook?.()
    stopUnmountHook()
  }
  stopUnmountHook = nuxtApp.hooks.hook('app:unmount' as any, cleanup)

  // Push initial state on load
  pushState((nuxtApp as any)._scripts || {})
})

function serializeScripts(scripts: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {}
  for (const [key, script] of Object.entries(scripts)) {
    result[key] = {
      src: script.src,
      key: script.key,
      registryKey: script.registryKey,
      registryMeta: script.registryMeta,
      loadedFrom: script.loadedFrom && script.loadedFrom !== 'unknown'
        ? script.loadedFrom
        : undefined,
      events: script.events,
      networkRequests: script.networkRequests,
      // Serialize $script status as a plain string (methods won't transfer)
      $script: script.$script
        ? {
            status: typeof script.$script.status === 'object'
              ? script.$script.status.value
              : script.$script.status,
          }
        : { status: 'unknown' },
    }
  }
  return result
}
