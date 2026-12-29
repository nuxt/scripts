import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { InstagramEmbedOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: InstagramEmbedOptions,
  label: 'Instagram Embed',
  category: 'content',
  serverHandlers: [
    { route: '/_scripts/embed/instagram', handler: './runtime/server/instagram-embed' },
    { route: '/_scripts/embed/instagram-image', handler: './runtime/server/instagram-embed-image' },
    { route: '/_scripts/embed/instagram-asset', handler: './runtime/server/instagram-embed-asset' },
  ],
  logo,
  stats: {
    urls: ['https://www.instagram.com/embed.js'],
    trackedData: [],
  },
})
