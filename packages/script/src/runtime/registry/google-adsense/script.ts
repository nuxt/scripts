import type { ScriptDefinition } from '../definition'
import type { GoogleAdsenseInput } from './index'
import { withQuery } from 'ufo'
import logo from './logo.ts'
import { GoogleAdsenseOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GoogleAdsenseOptions,
  label: 'Google Adsense',
  category: 'ad',
  envDefaults: { client: '' },
  bundle: {
    resolve: (options?: GoogleAdsenseInput) => {
      if (!options?.client)
        return false
      return withQuery('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', { client: options?.client })
    },
  },
  proxy: 'googleAnalytics',
  logo,
  stats: {
    urls: ['https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'],
    trackedData: ['page-views', 'retargeting', 'audiences'],
  },
})
