import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { CrispOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: CrispOptions,
  label: 'Crisp',
  category: 'support',
  envDefaults: { id: '' },
  bundle: true,
  logo,
  stats: {
    urls: ['https://client.crisp.chat/l.js'],
    trackedData: ['user-identity', 'events'],
    testId: 'b1021910-7ace-425a-9ef5-07f49e5ce417',
  },
})
