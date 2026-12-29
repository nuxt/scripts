import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'

export default (): ScriptDefinition => ({
  label: 'PayPal',
  src: false,
  envDefaults: { clientId: '' },
  category: 'payments',
  logo,
  stats: {
    urls: ['https://www.paypal.com/web-sdk/v6/core'],
    trackedData: ['transactions'],
  },
})
