import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { GravatarOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GravatarOptions,
  label: 'Gravatar',
  src: 'https://secure.gravatar.com/js/gprofiles.js',
  category: 'utility',
  bundle: true,
  proxy: {
    domains: ['secure.gravatar.com', 'gravatar.com'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  serverHandlers: [
    { route: '/_scripts/proxy/gravatar', handler: './runtime/server/gravatar-proxy' },
  ],
  logo,
  stats: {
    urls: ['https://secure.gravatar.com/js/gprofiles.js'],
    trackedData: [],
  },
})
