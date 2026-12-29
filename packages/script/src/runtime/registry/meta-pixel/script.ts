import type { ScriptDefinition } from '../definition'
import { PRIVACY_FULL } from '../definition.ts'
import logo from './logo.ts'
import { MetaPixelOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: MetaPixelOptions,
  label: 'Meta Pixel',
  src: 'https://connect.facebook.net/en_US/fbevents.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: true,
  proxy: {
    domains: ['connect.facebook.net', 'www.facebook.com', 'facebook.com', 'pixel.facebook.com'],
    privacy: { ...PRIVACY_FULL },
  },
  partytown: { forwards: ['fbq'] },
  logo,
  stats: {
    urls: ['https://connect.facebook.net/en_US/fbevents.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: '3925006',
  },
})
