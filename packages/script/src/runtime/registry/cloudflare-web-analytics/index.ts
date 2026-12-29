import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useExternalRegistryScript } from '../../utils'
import { CloudflareWebAnalyticsOptions } from './schema'

export { CloudflareWebAnalyticsOptions }

/**
 * Sample:
 * <!-- Cloudflare Web Analytics -->
 * <script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "12ee46bf598b45c2868bbc07a3073f58"}'></script>
 * <!-- End Cloudflare Web Analytics -->
 */

export interface CloudflareWebAnalyticsApi {
  __cfBeacon: {
    load: 'single'
    spa: boolean
    token: string
  }
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    __cfBeacon: CloudflareWebAnalyticsApi['__cfBeacon']
  }
}

export type CloudflareWebAnalyticsInput = RegistryScriptInput<typeof CloudflareWebAnalyticsOptions>

export function useScriptCloudflareWebAnalytics<T extends CloudflareWebAnalyticsApi>(_options?: CloudflareWebAnalyticsInput) {
  return useExternalRegistryScript<T, typeof CloudflareWebAnalyticsOptions>('cloudflareWebAnalytics', options => ({
    scriptInput: {
      'src': 'https://static.cloudflareinsights.com/beacon.min.js',
      'data-cf-beacon': JSON.stringify({ token: options.token, spa: options.spa ?? true }),
      'crossorigin': false,
    },
    schema: import.meta.dev ? CloudflareWebAnalyticsOptions : undefined,
    scriptOptions: {
      // Load early for Web Vitals unless the user chose another trigger.
      trigger: (options as CloudflareWebAnalyticsInput).scriptOptions?.trigger ?? 'client',
      use() {
        return { __cfBeacon: window.__cfBeacon }
      },
    },
  }), _options)
}
