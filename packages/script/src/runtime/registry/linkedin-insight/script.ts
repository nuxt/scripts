import type { ScriptDefinition } from '../definition'
import { PRIVACY_FULL } from '../definition.ts'
import logo from './logo.ts'
import { LinkedInInsightOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: LinkedInInsightOptions,
  label: 'LinkedIn Insight Tag',
  src: 'https://snap.licdn.com/li.lms-analytics/insight.min.js',
  category: 'ad',
  envDefaults: { id: '' },
  bundle: true,
  proxy: {
    domains: ['snap.licdn.com', 'px.ads.linkedin.com'],
    privacy: { ...PRIVACY_FULL },
  },
  partytown: { forwards: ['lintrk'] },
  logo,
  stats: {
    urls: ['https://snap.licdn.com/li.lms-analytics/insight.min.js'],
    trackedData: ['page-views', 'conversions', 'retargeting', 'audiences'],
    testId: '111143',
  },
})
