import type { RegistryScriptInput, UseScriptContext } from '#nuxt-scripts/types'
import { useRegistryScript } from '../utils'
import { MetaPixelOptions } from './schemas'

type StandardEvents = 'AddPaymentInfo' | 'AddToCart' | 'AddToWishlist' | 'CompleteRegistration' | 'Contact' | 'CustomizeProduct' | 'Donate' | 'FindLocation' | 'InitiateCheckout' | 'Lead' | 'Purchase' | 'Schedule' | 'Search' | 'StartTrial' | 'SubmitApplication' | 'Subscribe' | 'ViewContent'
interface EventObjectProperties {
  content_category?: string
  content_ids?: string[]
  content_name?: string
  content_type?: string
  contents?: { id: string, quantity: number }[]
  currency?: string
  delivery_category?: 'in_store' | 'curbside' | 'home_delivery'
  num_items?: number
  predicted_ltv?: number
  search_string?: string
  status?: 'completed' | 'updated' | 'viewed' | 'added_to_cart' | 'removed_from_cart' | (string & {})
  value?: number
  [key: string]: any
}
type ConsentAction = 'grant' | 'revoke'

type FbqArgs
  = | ['track', StandardEvents, EventObjectProperties?]
    | ['trackCustom', string, EventObjectProperties?]
    | ['trackSingle', string, StandardEvents, EventObjectProperties?]
    | ['trackSingleCustom', string, string, EventObjectProperties?]
    | ['init', string]
    | ['init', number, Record<string, any>?]
    | ['consent', ConsentAction]
  // fallback: allow any fbq call signature not covered above
    | [string, ...any[]]
type FbqFns = (...args: FbqArgs) => void

export interface MetaPixelApi {
  fbq: FbqFns & {
    push: FbqFns
    loaded: boolean
    version: string
    queue: any[]
  }
  _fbq: MetaPixelApi['fbq']
  callMethod?: FbqFns
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    fbq: MetaPixelApi['fbq']
    _fbq: MetaPixelApi['_fbq']
    callMethod?: MetaPixelApi['callMethod']
  }
}

export { MetaPixelOptions }
export type MetaPixelInput = RegistryScriptInput<typeof MetaPixelOptions, true, false>

export interface MetaPixelConsent {
  /** Call `fbq('consent','grant')`. */
  grant: () => void
  /** Call `fbq('consent','revoke')`. */
  revoke: () => void
}

export function useScriptMetaPixel<T extends MetaPixelApi>(_options?: MetaPixelInput): UseScriptContext<T, MetaPixelConsent> {
  const instance = useRegistryScript<T, typeof MetaPixelOptions>('metaPixel', options => ({
    scriptInput: {
      src: 'https://connect.facebook.net/en_US/fbevents.js',
      crossorigin: false,
    },
    schema: import.meta.dev
      ? MetaPixelOptions
      : undefined,
    scriptOptions: {
      use() {
        return { fbq: window.fbq }
      },
    },
    clientInit: import.meta.server
      ? undefined
      : () => {
          const fbq: MetaPixelApi['fbq'] = window.fbq = function (...params: any[]) {
            // @ts-expect-error untypeds
            if (fbq.callMethod) {
              // @ts-expect-error untyped
              fbq.callMethod(...params)
            }
            else if (params[0] === 'consent') {
              // fbevents replays this queue in order and stops at a revoke, so a grant queued
              // behind one never runs. Before it loads, consent replaces the pending state
              // ahead of every queued command.
              for (let i = fbq.queue.length - 1; i >= 0; i--) {
                if (fbq.queue[i][0] === 'consent')
                  fbq.queue.splice(i, 1)
              }
              fbq.queue.unshift(params)
            }
            else {
              fbq.queue.push(params)
            }
          } as any as MetaPixelApi['fbq']
          if (!window._fbq)
            window._fbq = fbq
          fbq.push = fbq
          fbq.loaded = true
          fbq.version = '2.0'
          fbq.queue = []
          if (options?.defaultConsent) {
            fbq('consent', options.defaultConsent === 'granted'
              ? 'grant'
              : 'revoke')
          }
          fbq('init', options?.id)
          if (options?.trackPageView !== false)
            fbq('track', 'PageView')
        },
  }), _options) as UseScriptContext<T, MetaPixelConsent>

  if (import.meta.client && !instance.consent) {
    instance.consent = {
      grant: () => (instance.proxy as unknown as MetaPixelApi).fbq('consent', 'grant'),
      revoke: () => (instance.proxy as unknown as MetaPixelApi).fbq('consent', 'revoke'),
    }
  }
  return instance
}
