import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { CloudflareWebAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: CloudflareWebAnalyticsOptions,
  label: 'Cloudflare Web Analytics',
  src: 'https://static.cloudflareinsights.com/beacon.min.js',
  category: 'analytics',
  envDefaults: { token: '' },
  bundle: true,
  // Cloudflare RUM cannot collect Worker subrequests. Keep collection in the browser.
  // https://developers.cloudflare.com/web-analytics/faq/#can-i-use-real-user-monitoring-rum-with-cloudflare-workers
  partytown: { forwards: ['__cfBeacon'] },
  logo,
  stats: {
    urls: ['https://static.cloudflareinsights.com/beacon.min.js'],
    trackedData: ['page-views'],
  },
})
