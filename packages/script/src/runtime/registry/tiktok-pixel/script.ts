import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { TikTokPixelOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: TikTokPixelOptions,
  label: 'TikTok Pixel',
  category: 'ad',
  envDefaults: { id: '' },
  // events.js embeds visitor IDs and country, and sets TikTok's _ttp cookie.
  // Bundling freezes those values. Proxying drops the cookie and replaces the visitor's location.
  partytown: { forwards: ['ttq.track', 'ttq.page', 'ttq.identify', 'ttq.grantConsent', 'ttq.revokeConsent', 'ttq.holdConsent'] },
  logo,
  stats: {
    urls: ['https://analytics.tiktok.com/i18n/pixel/events.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: 'C5ABC1234F5678',
  },
})
