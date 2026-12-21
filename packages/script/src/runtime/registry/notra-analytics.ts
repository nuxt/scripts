import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useRegistryScript } from '../utils'
import { NotraAnalyticsOptions } from './schemas'

export { NotraAnalyticsOptions }

export type NotraAnalyticsInput = RegistryScriptInput<typeof NotraAnalyticsOptions, false>

// notra.js has no global API: page views, web vitals, scroll depth and
// outbound clicks are recorded without calls.
export type NotraAnalyticsApi = Record<string, never>

const SCRIPT_HOST = 'https://static.usenotra.com'
const DEFAULT_API_URL = 'https://ingest.usenotra.com/api/collect'

// Every pinned build is served unchanged forever, so the tag below keeps
// working after new releases and the browser refuses any changed byte.
export const NOTRA_PINNED_BUILDS = {
  standard: {
    file: 'notra.e3f3063df4fc.js',
    integrity: 'sha384-kb98LGAnkhyy4cXVPILIGahFQnwbQldlfKE5y8zKkchCDwLJ0SvNqcgHUmXooPoC',
  },
  plus: {
    file: 'notra.plus.a3c49ff04d27.js',
    integrity: 'sha384-wFLjCvvnIH6sciuf0QO6RZZ4dFIxF1VVArhrwwtaMDHXfBsQRj1rXMgsdW3lX10c',
  },
} as const

export function useScriptNotraAnalytics<T extends NotraAnalyticsApi>(_options?: NotraAnalyticsInput) {
  return useRegistryScript<T, typeof NotraAnalyticsOptions>('notraAnalytics', (options, context) => {
    const build = options.errors ? NOTRA_PINNED_BUILDS.plus : NOTRA_PINNED_BUILDS.standard
    const customUrl = options.scriptUrl?.trim() || undefined
    // A `scriptInput.src` override replaces the src after this factory runs,
    // so the pinned hash would no longer match the file the browser loads.
    const pinned = !customUrl && !context.scriptInput?.src
    return {
      scriptInput: {
        'src': customUrl ?? `${SCRIPT_HOST}/${build.file}`,
        'integrity': pinned ? build.integrity : undefined,
        'crossorigin': pinned ? 'anonymous' : undefined,
        'data-key': options.webKey,
        // The tracker defaults the endpoint to the script's own origin, which
        // static.usenotra.com does not accept, so the endpoint is always set.
        'data-api': options.apiUrl || DEFAULT_API_URL,
        // The tracker checks that `data-hash` exists, not its value, so it is
        // left off entirely unless enabled.
        'data-hash': options.hash ? true : undefined,
      },
      schema: import.meta.dev ? NotraAnalyticsOptions : undefined,
      scriptOptions: {
        use() {
          return {} as T
        },
      },
    }
  }, _options)
}
