import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { PostHogOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: PostHogOptions,
  label: 'PostHog',
  src: false,
  category: 'analytics',
  envDefaults: { apiKey: '' },
  proxy: {
    domains: ['us-assets.i.posthog.com', 'us.i.posthog.com', 'eu-assets.i.posthog.com', 'eu.i.posthog.com'],
    privacy: { ...PRIVACY_IP_ONLY },
    autoInject: {
      field: 'apiHost',
      resolve: (proxyPrefix, config) => {
        const region = config.region || 'us'
        const host = region === 'eu' ? 'eu.i.posthog.com' : 'us.i.posthog.com'
        return `${proxyPrefix}/${host}`
      },
    },
    // PostHog supports `apiHost` for self-hosted instances and custom
    // reverse proxies. Without this, custom-host users are 403'd through
    // the proxy because only the SaaS US/EU hosts are allowlisted.
    configDomainFields: ['apiHost'],
  },
  logo,
  stats: {
    urls: ['https://us-assets.i.posthog.com/static/array.js'],
    trackedData: ['page-views', 'events', 'conversions', 'user-identity', 'session-replay', 'heatmaps', 'ab-testing'],
    testId: 'phc_test',
  },
})
