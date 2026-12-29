import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'Carbon Ads',
  category: 'ad',
  proxy: {
    domains: ['cdn.carbonads.com', 'srv.carbonads.net', 'cdn4.buysellads.net'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  logo,
  stats: {
    urls: ['https://cdn.carbonads.com/carbon.js?serve=CW7DTKJL&placement=unlighthousedev&format=cover'],
    trackedData: ['page-views'],
  },
})
