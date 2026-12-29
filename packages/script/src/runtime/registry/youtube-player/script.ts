import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'YouTube Player',
  category: 'video',
  bundle: true,
  proxy: {
    domains: ['www.youtube.com', 'www.youtube-nocookie.com', 'i.ytimg.com', 'static.doubleclick.net'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  logo,
  stats: {
    urls: ['https://www.youtube.com/iframe_api'],
    trackedData: ['video-engagement'],
  },
})
