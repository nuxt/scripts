import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { MapLibreOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: MapLibreOptions,
  label: 'MapLibre GL JS',
  // MapLibre GL JS v6 requires ES modules. Load it from the `maplibre-gl` package.
  src: false,
  category: 'content',
  logo,
  stats: {
    urls: [],
    trackedData: [],
  },
})
