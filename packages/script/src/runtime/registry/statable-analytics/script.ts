import type { ScriptDefinition } from '../definition'
import type { StatableAnalyticsInput } from './index'
import logo from './logo.ts'
import { StatableAnalyticsOptions } from './schema.ts'

// No proxy: Statable hashes the connecting IP and user agent into its
// visitor identity, so proxied beacons would collapse every visitor into
// one. Same family as Fathom (#720) and Pulse.
export default (): ScriptDefinition => ({
  schema: StatableAnalyticsOptions,
  label: 'Statable Analytics',
  category: 'analytics',
  envDefaults: { siteId: '' },
  // Bundling needs no SDK patch: the composable pins `data-id` and
  // `data-tracking-api` on the script element, so the bundled copy keeps
  // reporting to the right site and endpoint.
  bundle: {
    resolve: (options?: StatableAnalyticsInput) => {
      if (!options?.siteId || !/^\d+$/.test(options.siteId))
        return false
      const host = (options.host || 'https://statable.com').replace(/\/+$/, '')
      return `${host}/js/${options.siteId}/s.js`
    },
  },
  logo,
  stats: {
    urls: ['https://statable.com/js/3078194/s.js'],
    trackedData: ['page-views', 'events', 'conversions', 'scrolls'],
  },
})
