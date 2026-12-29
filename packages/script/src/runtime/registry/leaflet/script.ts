import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { LeafletOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: LeafletOptions,
  label: 'Leaflet',
  src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  category: 'content',
  bundle: true,
  logo,
  stats: {
    urls: ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'],
    trackedData: [],
  },
})
