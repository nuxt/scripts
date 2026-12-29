import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { DatabuddyAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: DatabuddyAnalyticsOptions,
  label: 'Databuddy Analytics',
  category: 'analytics',
  envDefaults: { clientId: '' },
  bundle: {
    resolve: () => 'https://cdn.databuddy.cc/databuddy.js',
  },
  proxy: {
    domains: ['cdn.databuddy.cc', 'basket.databuddy.cc'],
    privacy: { ...PRIVACY_IP_ONLY },
    autoInject: { field: 'apiUrl', target: 'basket.databuddy.cc' },
    configDomainFields: ['scriptUrl'],
  },
  logo,
  stats: {
    urls: ['https://cdn.databuddy.cc/databuddy.js'],
    trackedData: ['page-views', 'events'],
  },
})
