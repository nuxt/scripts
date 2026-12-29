import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { UmamiAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: UmamiAnalyticsOptions,
  label: 'Umami Analytics',
  category: 'analytics',
  envDefaults: { websiteId: '' },
  bundle: {
    resolve: () => 'https://cloud.umami.is/script.js',
  },
  proxy: {
    domains: ['cloud.umami.is', 'api-gateway.umami.dev'],
    privacy: { ...PRIVACY_IP_ONLY },
    autoInject: { field: 'hostUrl', target: 'cloud.umami.is' },
  },
  partytown: { forwards: ['umami', 'umami.track'] },
  logo,
  stats: {
    urls: ['https://cloud.umami.is/script.js'],
    trackedData: ['page-views', 'events'],
  },
})
