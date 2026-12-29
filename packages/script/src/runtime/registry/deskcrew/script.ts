import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { DeskCrewOptions } from './schema.ts'

// DeskCrew serves one mutable bundle from its own origin and derives its API
// origin from the executing script's own `src`. Bundling to /_scripts/assets
// would repoint every widget API call at the consuming site's origin, and
// proxying would put the consuming site's server in the path of live chat
// polling. Both capabilities are therefore intentionally absent.
export default (): ScriptDefinition => ({
  schema: DeskCrewOptions,
  label: 'DeskCrew',
  category: 'support',
  envDefaults: { widgetKey: '', board: '' },
  logo,
  stats: {
    urls: ['https://deskcrew.io/desk.js'],
    trackedData: ['user-identity', 'events', 'errors'],
    testId: 'pub_deskcrewdemo',
  },
})
