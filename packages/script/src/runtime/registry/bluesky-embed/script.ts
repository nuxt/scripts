import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { BlueskyEmbedOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: BlueskyEmbedOptions,
  label: 'Bluesky Embed',
  category: 'content',
  serverHandlers: [
    { route: '/_scripts/embed/bluesky', handler: './runtime/server/bluesky-embed' },
    { route: '/_scripts/embed/bluesky-image', handler: './runtime/server/bluesky-embed-image' },
  ],
  logo,
  stats: {
    urls: [],
    trackedData: [],
  },
})
