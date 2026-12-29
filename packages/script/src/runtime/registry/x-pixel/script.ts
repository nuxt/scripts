import type { ScriptDefinition } from '../definition'
import { PRIVACY_FULL } from '../definition.ts'
import logo from './logo.ts'
import { XPixelOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: XPixelOptions,
  label: 'X Pixel',
  src: 'https://static.ads-twitter.com/uwt.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: true,
  proxy: {
    domains: ['analytics.twitter.com', 'static.ads-twitter.com', 't.co'],
    privacy: { ...PRIVACY_FULL },
  },
  partytown: { forwards: ['twq'] },
  logo,
  stats: {
    urls: ['https://static.ads-twitter.com/uwt.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: 'ol7lz',
  },
})
