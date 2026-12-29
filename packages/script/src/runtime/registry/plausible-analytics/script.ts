import type { ScriptDefinition } from '../definition'
import type { PlausibleAnalyticsInput } from './index'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'Plausible Analytics',
  category: 'analytics',
  envDefaults: { scriptId: '' },
  bundle: {
    resolve: (options?: PlausibleAnalyticsInput) => {
      // Self-hosted Plausible: when a custom `scriptInput.src` is provided,
      // bundle from that origin instead of the default plausible.io CDN.
      const userSrc = (options as any)?.scriptInput?.src
      if (typeof userSrc === 'string' && userSrc.trim().length > 0)
        return userSrc.trim()
      if (!options?.scriptId)
        throw new TypeError('plausibleAnalytics requires scriptId')
      return `https://plausible.io/js/pa-${options.scriptId}.js`
    },
  },
  proxy: {
    domains: ['plausible.io'],
    privacy: { ...PRIVACY_IP_ONLY },
    autoInject: { field: 'endpoint', target: 'plausible.io/api/event' },
  },
  partytown: { forwards: ['plausible'] },
  logo,
  stats: {
    urls: ['https://plausible.io/js/script.js'],
    trackedData: ['page-views', 'events', 'conversions'],
  },
})
