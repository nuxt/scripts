import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { VercelAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: VercelAnalyticsOptions,
  label: 'Vercel Analytics',
  src: 'https://va.vercel-scripts.com/v1/script.js',
  category: 'analytics',
  bundle: true,
  proxy: {
    domains: ['va.vercel-scripts.com', 'vitals.vercel-insights.com'],
    privacy: { ...PRIVACY_IP_ONLY },
    configDomainFields: ['endpoint'],
  },
  logo,
  stats: {
    urls: ['https://va.vercel-scripts.com/v1/script.js'],
    trackedData: ['page-views', 'events'],
  },
})
