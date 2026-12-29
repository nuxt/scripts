import type { ScriptDefinition } from '../definition'
import type { ClarityInput } from './index'
import { PRIVACY_HEATMAP } from '../definition.ts'
import logo from './logo.ts'
import { ClarityOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: ClarityOptions,
  label: 'Clarity',
  category: 'analytics',
  envDefaults: { id: '' },
  bundle: {
    resolve(options?: ClarityInput) {
      if (!options?.id)
        return false
      return `https://www.clarity.ms/tag/${options?.id}`
    },
  },
  proxy: {
    // Clarity buckets visitors across letter/hash-prefixed shards (a/b/c/d/e/k/...).
    // Microsoft adds shards over time, so an enumerated list silently 403s
    // through the proxy when an unlisted letter is rolled out (#728-class bug).
    // `*.clarity.ms` covers the full surface at runtime. Literal hosts are
    // also required because build-time URL rewriting filters wildcards; the
    // bootstrap currently loads its SDK from `scripts`, uploads to `p`, and
    // synchronizes consent through `c`.
    domains: ['www.clarity.ms', 'scripts.clarity.ms', 'p.clarity.ms', 'c.clarity.ms', '*.clarity.ms'],
    privacy: { ...PRIVACY_HEATMAP },
  },
  partytown: { forwards: ['clarity'] },
  logo,
  stats: {
    urls: ['https://www.clarity.ms/tag/mqk2m9dr2v'],
    trackedData: ['page-views', 'session-replay', 'heatmaps', 'clicks', 'scrolls'],
    testId: 'mqk2m9dr2v',
  },
})
