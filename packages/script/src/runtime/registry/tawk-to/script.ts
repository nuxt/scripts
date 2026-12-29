import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { TawkToOptions } from './schema.ts'

// Bundle/proxy: unverified for Tawk, left off rather than guessed at.
export default (): ScriptDefinition => ({
  schema: TawkToOptions,
  label: 'Tawk.to',
  category: 'support',
  envDefaults: { propertyId: '', widgetId: '' },
  logo,
  stats: {
    urls: ['https://embed.tawk.to/68496650ddf9cd19094b4530/1itfbfagd'],
    trackedData: ['user-identity', 'events'],
    testId: '68496650ddf9cd19094b4530',
  },
})
