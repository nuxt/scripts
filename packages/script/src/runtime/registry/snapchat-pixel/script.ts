import type { ScriptDefinition } from '../definition'
import { PRIVACY_FULL } from '../definition.ts'
import logo from './logo.ts'
import { SnapTrPixelOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: SnapTrPixelOptions,
  label: 'Snapchat Pixel',
  src: 'https://sc-static.net/scevent.min.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: {
    sdkPatches: [{ type: 'replace-new-url-host', host: 'sc-static.net' }],
  },
  proxy: {
    domains: ['sc-static.net', 'tr.snapchat.com', 'pixel.tapad.com'],
    privacy: { ...PRIVACY_FULL },
    sdkPatches: [
      { type: 'replace-new-url-host', host: 'sc-static.net' },
      { type: 'replace-script-loader-url', fromDomain: 'tr.snapchat.com', pathPrefix: '/config' },
    ],
  },
  partytown: { forwards: ['snaptr'] },
  logo,
  stats: {
    urls: ['https://sc-static.net/scevent.min.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: '2295cbcc-cb3f-4727-8c09-1133b742722c',
  },
})
