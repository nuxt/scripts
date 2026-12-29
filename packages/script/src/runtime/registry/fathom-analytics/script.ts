import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { FathomAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: FathomAnalyticsOptions,
  label: 'Fathom Analytics',
  src: 'https://cdn.usefathom.com/script.js',
  category: 'analytics',
  envDefaults: { site: '' },
  // Fathom ignores X-Forwarded-For and flags proxied visitors as bots (#720).
  // This patch lets the browser send beacons directly from a local bundle.
  bundle: {
    sdkPatches: [{ type: 'neutralize-domain-check', domain: 'cdn.usefathom.com' }],
  },
  logo,
  stats: {
    urls: ['https://cdn.usefathom.com/script.js'],
    trackedData: ['page-views', 'events', 'conversions'],
  },
})
