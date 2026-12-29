import type { ScriptDefinition } from '../definition'
import type { IntercomInput } from './index'
import { joinURL } from 'ufo'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { IntercomOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: IntercomOptions,
  label: 'Intercom',
  category: 'support',
  envDefaults: { app_id: '' },
  bundle: {
    resolve(options?: IntercomInput) {
      if (!options?.app_id)
        return false
      return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
    },
  },
  proxy: {
    domains: ['widget.intercom.io', 'api-iam.intercom.io', 'api-iam.eu.intercom.io', 'api-iam.au.intercom.io', 'js.intercomcdn.com', 'downloads.intercomcdn.com', 'video-messages.intercomcdn.com'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  logo,
  stats: {
    urls: ['https://widget.intercom.io/widget/akg5rmxb'],
    trackedData: ['user-identity', 'events'],
    testId: 'akg5rmxb',
  },
})
