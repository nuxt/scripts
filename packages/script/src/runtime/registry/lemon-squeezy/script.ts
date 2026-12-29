import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'Lemon Squeezy',
  src: false,
  category: 'payments',
  proxy: {
    domains: ['assets.lemonsqueezy.com', 'app.lemonsqueezy.com'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  logo,
  stats: {
    urls: ['https://assets.lemonsqueezy.com/lemon.js'],
    trackedData: ['transactions'],
  },
})
