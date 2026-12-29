import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { MatomoAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: MatomoAnalyticsOptions,
  label: 'Matomo Analytics',
  category: 'analytics',
  envDefaults: { matomoUrl: '' },
  proxy: {
    domains: ['cdn.matomo.cloud'],
    privacy: { ...PRIVACY_IP_ONLY },
    configDomainFields: ['matomoUrl', 'trackerUrl'],
  },
  partytown: { forwards: ['_paq.push'] },
  logo,
  stats: {
    urls: ['https://cdn.matomo.cloud/demo.matomo.cloud/matomo.js'],
    trackedData: ['page-views', 'events', 'conversions', 'user-identity', 'heatmaps', 'ab-testing'],
  },
})
