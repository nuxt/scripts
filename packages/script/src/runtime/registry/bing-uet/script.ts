import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { BingUetOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: BingUetOptions,
  label: 'Bing UET',
  src: 'https://bat.bing.com/bat.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: true,
  partytown: { forwards: ['uetq.push'] },
  logo,
  stats: {
    urls: ['https://bat.bing.com/bat.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: '247021147',
  },
})
