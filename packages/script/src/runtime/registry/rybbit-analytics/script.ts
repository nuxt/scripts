import type { ScriptDefinition } from '../definition'
import type { RybbitAnalyticsInput } from './index'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { RybbitAnalyticsOptions } from './schema.ts'

const rybbitEndpointPatch = { type: 'replace-src-split', separator: '/script.js', fromDomain: 'app.rybbit.io', appendPath: 'api' } as const

export default (): ScriptDefinition => ({
  schema: RybbitAnalyticsOptions,
  label: 'Rybbit Analytics',
  category: 'analytics',
  envDefaults: { siteId: '' },
  bundle: {
    sdkPatches: [rybbitEndpointPatch],
    resolve: (options?: RybbitAnalyticsInput) => {
      const host = options?.analyticsHost
      if (host && !host.startsWith('/'))
        return `${host}/script.js`
      return 'https://app.rybbit.io/api/script.js'
    },
  },
  proxy: {
    domains: ['app.rybbit.io'],
    privacy: { ...PRIVACY_IP_ONLY },
    autoInject: { field: 'analyticsHost', target: 'app.rybbit.io/api' },
    sdkPatches: [rybbitEndpointPatch],
  },
  logo,
  stats: {
    urls: ['https://app.rybbit.io/api/script.js'],
    trackedData: ['page-views', 'events'],
  },
})
