import type { ScriptDefinition } from '../definition'
import type { MixpanelAnalyticsInput } from './index'
import logo from './logo.ts'
import { MixpanelAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: MixpanelAnalyticsOptions,
  label: 'Mixpanel',
  category: 'analytics',
  envDefaults: { token: '' },
  bundle: {
    resolve: (options?: MixpanelAnalyticsInput) => {
      if (!options?.token)
        return false
      return 'https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js'
    },
  },
  partytown: { forwards: ['mixpanel', 'mixpanel.init', 'mixpanel.track', 'mixpanel.identify', 'mixpanel.people.set', 'mixpanel.reset', 'mixpanel.register', 'mixpanel.opt_in_tracking', 'mixpanel.opt_out_tracking'] },
  logo,
  stats: {
    urls: ['https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js'],
    trackedData: ['page-views', 'events', 'conversions', 'user-identity'],
  },
})
