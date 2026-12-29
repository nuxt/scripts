import type { UseScriptInput } from '@unhead/vue'
import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useExternalRegistryScript } from '../../utils'
import { XPixelOptions } from './schema'

interface ContentProperties {
  content_type?: string | null
  content_id?: string | number | null
  content_name?: string | null
  content_price?: string | number | null
  num_items?: string | number | null
  content_group_id?: string | number | null
}

interface EventObjectProperties {
  // this is the same as Twitter events
  value?: string | number | null
  currency?: string | null
  conversion_id?: string | number | null
  email_address?: string | null
  phone_number?: string | null
  contents: ContentProperties[]
}

type TwqFns
  = ((event: 'event', eventId: string, data?: EventObjectProperties) => void)
    & ((event: 'config', id: string) => void)
    & ((event: (string & {}), ...params: any[]) => void)

export interface XPixelApi {
  twq: TwqFns & {
    loaded: boolean
    version: string
    queue: any[]
  }
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    twq: XPixelApi['twq']
  }
}

export { XPixelOptions }
export type XPixelInput = RegistryScriptInput<typeof XPixelOptions, true, false>

export function useScriptXPixel<T extends XPixelApi>(_options?: XPixelInput) {
  return useExternalRegistryScript<T, typeof XPixelOptions>('xPixel', (options) => {
    return ({
      scriptInput: {
        src: 'https://static.ads-twitter.com/uwt.js',
        crossorigin: false,
      } as UseScriptInput,
      clientInit: import.meta.server
        ? undefined
        : () => {
          // @ts-expect-error untyped
            const s = window.twq = function (...args) {
              // @ts-expect-error untyped
              if (s.exe) {
                // @ts-expect-error untyped
                s.exe(...args)
              }
              else {
                // @ts-expect-error untyped
                s.queue.push(args)
              }
            }
            // @ts-expect-error untyped
            s.version = options?.version || '1.1'
            // @ts-expect-error untyped
            s.queue = [
              ['config', options?.id],
            ]
          },
      schema: import.meta.dev ? XPixelOptions : undefined,
      scriptOptions: {
        use() {
          return { twq: window.twq }
        },
      },
    })
  }, _options)
}
