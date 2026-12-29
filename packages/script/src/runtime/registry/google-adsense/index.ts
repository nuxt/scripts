import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useHead } from 'nuxt/app'
import { useExternalRegistryScript } from '../../utils'
import { GoogleAdsenseOptions } from './schema'

export { GoogleAdsenseOptions }

export type GoogleAdsenseInput = RegistryScriptInput<typeof GoogleAdsenseOptions, true, false>

export interface GoogleAdsenseApi {
  /**
   * The Google Adsense API.
   */
  adsbygoogle: any[] & { loaded?: boolean }
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    adsbygoogle: GoogleAdsenseApi['adsbygoogle']
  }
}

/**
 * useScriptGoogleAdsense
 *
 * A 3P wrapper for Google Analytics that takes an options input to feed into third-party-capital({@link https://github.com/GoogleChromeLabs/third-party-capital}), which returns instructions for nuxt-scripts.
 */
export function useScriptGoogleAdsense<T extends GoogleAdsenseApi>(_options?: GoogleAdsenseInput) {
  // Note: inputs.useScriptInput is not usable, needs to be normalized
  return useExternalRegistryScript<T, typeof GoogleAdsenseOptions>('googleAdsense', options => ({
    scriptInput: {
      src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
    },
    schema: import.meta.dev ? GoogleAdsenseOptions : undefined,
    scriptOptions: {
      use() {
        return { adsbygoogle: window.adsbygoogle }
      },
      beforeInit() {
        if (options?.client) {
          useHead({
            // Add meta tag for Google Adsense account
            meta: [
              {
                name: 'google-adsense-account',
                content: options.client,
              },
            ],
            // Inject Auto Ads script dynamically
            script: [
              {
                innerHTML: `
                (adsbygoogle = window.adsbygoogle || []).push({
                  google_ad_client: "${options.client}",
                  enable_page_level_ads: ${options.autoAds ?? false}
                });
                `,
                type: 'text/javascript',
              },
            ],
          })
        }
      },
    },
  }), _options)
}
