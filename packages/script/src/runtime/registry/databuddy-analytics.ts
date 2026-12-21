import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useRegistryScript } from '../utils'
import { DatabuddyAnalyticsOptions } from './schemas'

export { DatabuddyAnalyticsOptions }

export type DatabuddyAnalyticsInput = RegistryScriptInput<typeof DatabuddyAnalyticsOptions, false>

export interface DatabuddyAnalyticsApi {
  /**
   * Track a custom event.
   * @param eventName Name of the event (use snake_case)
   * @param properties Optional event properties
   */
  track: (eventName: string, properties?: Record<string, any>) => Promise<any> | any | void

  /**
   * Manually record a page / screen view. Useful for SPA route changes.
   * @param path Optional path to record (defaults to current location)
   * @param properties Optional additional properties for the screen view
   */
  screenView: (path?: string, properties?: Record<string, any>) => void

  /**
   * Set properties that will be attached to all future events (e.g. user_id).
   * @param properties Key/value map of properties to attach globally
   */
  setGlobalProperties: (properties: Record<string, any>) => void

  /**
   * @deprecated Removed from the current tracker. Use `track`.
   */
  trackCustomEvent: (eventName: string, properties?: Record<string, any>) => void

  /**
   * Clears session and anonymous identifiers (useful on logout).
   */
  clear: () => void

  /**
   * Force immediate sending of any queued/batched events.
   */
  flush: () => void
}

declare global {
  interface Window {
    databuddy?: DatabuddyAnalyticsApi
    db?: DatabuddyAnalyticsApi
  }
}

const ARRAY_OPTIONS = {
  skipPaths: 'skipPatterns',
  maskPaths: 'maskPatterns',
  stripParams: 'stripParams',
  linkDomains: 'linkDomains',
} as const

const FORWARDED_OPTIONS = [
  'apiUrl',
  'disabled',
  'trackWebVitals',
  'trackErrors',
  'trackOutgoingLinks',
  'trackInteractions',
  'trackAttributes',
  'trackHashChanges',
  'trackNetwork',
  'cleanUrl',
  'anonymizeVisitorIds',
  'ignoreBotDetection',
  'usePixel',
  'batchSize',
  'batchTimeout',
  'enableRetries',
  'maxRetries',
  'initialRetryDelay',
  'samplingRate',
  'sdk',
  'sdkVersion',
] as const

/**
 * The config the tracker reads, keyed by its own option names. Deprecated
 * options are dropped, and `enableBatching: false` becomes a batch of one,
 * as in Databuddy's own SDK.
 */
export function databuddyTrackerConfig(options: DatabuddyAnalyticsInput): Record<string, unknown> {
  const config: Record<string, unknown> = { clientId: options.clientId }
  for (const key of FORWARDED_OPTIONS) {
    if (options[key] !== undefined)
      config[key] = options[key]
  }
  for (const [key, trackerKey] of Object.entries(ARRAY_OPTIONS)) {
    const value = options[key as keyof typeof ARRAY_OPTIONS]
    if (value !== undefined)
      config[trackerKey] = value
  }
  // The pixel transport resolves `/px.jpg` against apiUrl, which throws for
  // the relative first-party proxy path, so fetch stays the transport there.
  if (config.usePixel && typeof config.apiUrl === 'string' && !/^https?:\/\//.test(config.apiUrl))
    delete config.usePixel
  if (options.enableBatching === false) {
    config.batchSize = 1
    config.batchTimeout = 0
  }
  return config
}

function toDataAttributes(config: Record<string, unknown>) {
  // Explicit `false` must reach the tag: `trackInteractions` defaults to on.
  return Object.fromEntries(Object.entries(config).map(([key, value]) => [
    `data-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`,
    typeof value === 'object' ? JSON.stringify(value) : String(value),
  ]))
}

export function useScriptDatabuddyAnalytics<T extends DatabuddyAnalyticsApi>(_options?: DatabuddyAnalyticsInput) {
  return useRegistryScript<T, typeof DatabuddyAnalyticsOptions>('databuddyAnalytics', (options) => {
    return {
      scriptInput: {
        src: options?.scriptUrl || 'https://cdn.databuddy.cc/databuddy.js',
        ...toDataAttributes(databuddyTrackerConfig(options)),
      },
      schema: import.meta.dev ? DatabuddyAnalyticsOptions : undefined,
      // The tracker reads its tag through document.currentScript, and falls
      // back to a script whose src contains "/databuddy.js". A bundled copy
      // served from /_scripts/<hash>.js can miss that fallback, so the same
      // config is also set on window.databuddyConfig.
      clientInit: import.meta.server
        ? undefined
        : () => {
            const existing = (window as any).databuddyConfig
            const config = { ...existing, ...databuddyTrackerConfig(options) }
            // A caller that disabled tracking in beforeInit keeps that decision.
            if (existing?.disabled === true)
              config.disabled = true
            ;(window as any).databuddyConfig = config
          },
      scriptOptions: {
        use() {
          if (typeof window === 'undefined') {
            return null as unknown as T
          }
          // Prefer the lightweight proxy (db) if available, else raw tracker instance
          return (window.db || window.databuddy || null) as unknown as T
        },
      },
    }
  }, _options)
}
