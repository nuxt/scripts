import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { UsercentricsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: UsercentricsOptions,
  label: 'Usercentrics',
  // The composable adds the required `data-ruleset-id` attribute.
  // The consent manager needs the vendor origin for signature and policy lookups.
  src: 'https://web.cmp.usercentrics.eu/ui/loader.js',
  category: 'utility',
  envDefaults: { rulesetId: '' },
  logo,
  stats: {
    urls: ['https://web.cmp.usercentrics.eu/ui/loader.js', 'https://web.cmp.usercentrics.eu/modules/autoblocker.js'],
    trackedData: [],
  },
})
