import type { ScriptDefinition } from '../definition'
import { PRIVACY_FULL } from '../definition.ts'
import logo from './logo.ts'
import { RedditPixelOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: RedditPixelOptions,
  label: 'Reddit Pixel',
  src: 'https://www.redditstatic.com/ads/pixel.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: true,
  proxy: {
    domains: ['www.redditstatic.com', 'alb.reddit.com', 'pixel-config.reddit.com'],
    privacy: { ...PRIVACY_FULL },
  },
  partytown: { forwards: ['rdt'] },
  logo,
  stats: {
    urls: ['https://www.redditstatic.com/ads/pixel.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: 'a2_ilz4u0kbdr3v',
  },
})
