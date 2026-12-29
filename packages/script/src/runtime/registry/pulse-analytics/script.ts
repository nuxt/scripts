import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { PulseAnalyticsOptions } from './schema.ts'

// No proxy: Pulse derives visitor identity from the connecting IP, so proxied
// beacons collapse every visitor into one. Same family as Fathom (#720).
export default (): ScriptDefinition => ({
  schema: PulseAnalyticsOptions,
  label: 'Pulse Analytics',
  src: 'https://js.ciphera.net/script.js',
  category: 'analytics',
  envDefaults: { domain: '' },
  // Bundling needs no SDK patch: the tracker reads data-* from its own
  // script element and posts to `data-api` wherever it is served from.
  bundle: true,
  logo,
  stats: {
    urls: ['https://js.ciphera.net/script.js'],
    trackedData: ['page-views', 'events', 'conversions', 'scrolls'],
  },
})
