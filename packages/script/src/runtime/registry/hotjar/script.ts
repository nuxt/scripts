import type { ScriptDefinition } from '../definition'
import type { HotjarInput } from './index'
import { withQuery } from 'ufo'
import { PRIVACY_HEATMAP } from '../definition.ts'
import logo from './logo.ts'
import { HotjarOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: HotjarOptions,
  label: 'Hotjar',
  category: 'analytics',
  envDefaults: { id: '' },
  bundle: {
    resolve(options?: HotjarInput) {
      if (!options?.id)
        return false
      return withQuery(`https://static.hotjar.com/c/hotjar-${options?.id || ''}.js`, { sv: options?.sv || '6' })
    },
  },
  proxy: {
    domains: ['static.hotjar.com', 'script.hotjar.com', 'vars.hotjar.com', 'in.hotjar.com', 'vc.hotjar.com', 'vc.hotjar.io', 'metrics.hotjar.io', 'insights.hotjar.com', 'ask.hotjar.io', 'events.hotjar.io', 'identify.hotjar.com', 'surveystats.hotjar.io'],
    privacy: { ...PRIVACY_HEATMAP },
  },
  logo,
  stats: {
    urls: ['https://static.hotjar.com/c/hotjar-3925006.js?sv=6'],
    trackedData: ['page-views', 'session-replay', 'heatmaps', 'clicks', 'scrolls', 'form-submissions'],
    testId: 3925006,
  },
})
