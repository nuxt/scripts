import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { AhrefsAnalyticsOptions } from './schema.ts'

const ahrefsEndpointPatch = { type: 'replace-new-url-origin', fromDomain: 'analytics.ahrefs.com' } as const

export default (): ScriptDefinition => ({
  schema: AhrefsAnalyticsOptions,
  label: 'Ahrefs Web Analytics',
  src: 'https://analytics.ahrefs.com/analytics.js',
  category: 'analytics',
  envDefaults: { key: '' },
  bundle: { sdkPatches: [ahrefsEndpointPatch] },
  proxy: {
    domains: ['analytics.ahrefs.com'],
    privacy: { ...PRIVACY_IP_ONLY },
    sdkPatches: [ahrefsEndpointPatch],
  },
  logo,
  stats: {
    urls: ['https://analytics.ahrefs.com/analytics.js'],
    trackedData: ['page-views', 'events'],
    testId: 'test-ahrefs-key',
  },
})
