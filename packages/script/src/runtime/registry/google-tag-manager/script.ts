import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { GoogleTagManagerOptions } from './schema.ts'

// gtm.js embeds the request's country and region for consent decisions.
// A build-time copy would apply the build machine's region to everyone.
export default (): ScriptDefinition => ({
  schema: GoogleTagManagerOptions,
  label: 'Google Tag Manager',
  category: 'tag-manager',
  envDefaults: { id: '' },
  logo,
  stats: {
    urls: ['https://www.googletagmanager.com/gtm.js?id=GTM-MWW974PF'],
    trackedData: ['tag-injection'],
  },
})
