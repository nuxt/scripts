import type { ScriptDefinition } from '../definition'
import type { SegmentInput } from './index'
import { joinURL } from 'ufo'
import logo from './logo.ts'
import { SegmentOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: SegmentOptions,
  label: 'Segment',
  category: 'analytics',
  envDefaults: { writeKey: '' },
  bundle: {
    resolve: (options?: SegmentInput) => {
      return joinURL('https://cdn.segment.com/analytics.js/v1', options?.writeKey || '', 'analytics.min.js')
    },
  },
  partytown: { forwards: ['analytics', 'analytics.track', 'analytics.page', 'analytics.identify'] },
  logo,
  stats: {
    urls: ['https://cdn.segment.com/analytics.js/v1/KBXOGxgqMFjm2mxtJDJg0iDn5AnGYb9C/analytics.min.js'],
    trackedData: ['page-views', 'events', 'conversions', 'user-identity'],
  },
})
