import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { SpeedCurveOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: SpeedCurveOptions,
  label: 'SpeedCurve LUX',
  src: false,
  category: 'analytics',
  envDefaults: { id: '' },
  logo,
  stats: {
    urls: ['https://cdn.speedcurve.com/js/lux.js'],
    trackedData: ['page-views', 'performance-timings', 'errors'],
  },
})
