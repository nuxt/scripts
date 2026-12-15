import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { joinURL } from 'ufo'
import { useRegistryScript } from '../utils'
import { SegmentOptions } from './schemas'

export { SegmentOptions }

export type SegmentInput = RegistryScriptInput<typeof SegmentOptions>

interface AnalyticsApi {
  track: (event: string, properties?: Record<string, any>) => void
  page: (name?: string, properties?: Record<string, any>) => void
  identify: (userId: string, traits?: Record<string, any>, options?: Record<string, any>) => void
  group: (groupId: string, traits?: Record<string, any>, options?: Record<string, any>) => void
  alias: (userId: string, previousId: string, options?: Record<string, any>) => void
  reset: () => void
  /**
   * @internal
   */
  methods: string[]
  /**
   * @internal
   */
  factory: (method: string) => (...args: any[]) => AnalyticsApi
  /**
   * @internal
   */
  push: (args: any[]) => void
}

export type SegmentApi = Pick<AnalyticsApi, 'track' | 'page' | 'identify' | 'group' | 'alias' | 'reset'>

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    track: SegmentApi['track']
    page: SegmentApi['page']
    identify: SegmentApi['identify']
    group: SegmentApi['group']
    alias: SegmentApi['alias']
    reset: SegmentApi['reset']
  }
}

const methods = [
  'track',
  'page',
  'identify',
  'group',
  'alias',
  'reset',
]

export function useScriptSegment<T extends SegmentApi>(_options?: SegmentInput) {
  return useRegistryScript<T, typeof SegmentOptions>('segment', (options) => {
    const k = (options?.analyticsKey ?? 'analytics') as keyof Window
    return {
      scriptInput: {
        'data-global-segment-analytics-key': k,
        'src': joinURL('https://cdn.segment.com/analytics.js/v1', options?.writeKey || '', 'analytics.min.js'),
      },
      clientInit: import.meta.server
        ? undefined
        : () => {
          // @ts-expect-error untyped
            window[k] = window[k] || []
            window[k].methods = methods
            window[k].factory = function (method: string) {
              return function (...params: any[]) {
                const args = Array.prototype.slice.call(params)
                args.unshift(method)
                window[k].push(args)
                return window[k]
              }
            }
            for (let i = 0; i < window[k].methods.length; i++) {
              const key = window[k].methods[i]
              window[k][key] = window[k].factory(key)
            }
            window[k].page()
          },
      schema: import.meta.dev
        ? SegmentOptions
        : undefined,
      scriptOptions: {
        use() {
          return methods.reduce((acc, key) => {
            // @ts-expect-error untyped
            acc[key] = window[k].factory(key) as SegmentApi['analytics']
            return acc
          }, {})
        },
      },
    }
  }, _options)
}
