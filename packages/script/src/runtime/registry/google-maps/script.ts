import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { GoogleMapsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GoogleMapsOptions,
  label: 'Google Maps',
  envDefaults: { apiKey: '' },
  category: 'content',
  logo,
  stats: {
    urls: [], // Dynamic URL with API key
    trackedData: [],
  },
})
