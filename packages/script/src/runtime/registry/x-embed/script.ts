import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { XEmbedOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: XEmbedOptions,
  label: 'X Embed',
  category: 'content',
  serverHandlers: [
    { route: '/_scripts/embed/x', handler: './runtime/server/x-embed' },
    { route: '/_scripts/embed/x-image', handler: './runtime/server/x-embed-image' },
  ],
  logo,
  stats: {
    urls: ['https://platform.twitter.com/widgets.js'],
    trackedData: [],
  },
})
