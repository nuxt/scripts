import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'Vimeo Player',
  category: 'video',
  bundle: true,
  proxy: {
    domains: ['player.vimeo.com', 'i.vimeocdn.com', 'f.vimeocdn.com', 'fresnel.vimeocdn.com'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  logo,
  stats: {
    urls: ['https://player.vimeo.com/api/player.js'],
    trackedData: ['video-engagement'],
  },
})
