import type { ScriptDefinition } from '../definition'
import type { NpmInput } from './index'
import { withBase } from 'ufo'
import logo from './logo.ts'
import { NpmOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: NpmOptions,
  label: 'NPM',
  category: 'cdn',
  bundle: {
    resolve(options?: NpmInput) {
      return withBase(options?.file || '', `https://unpkg.com/${options?.packageName || ''}@${options?.version || 'latest'}`)
    },
  },
  logo,
  stats: {
    urls: [], // Dynamic per package
    trackedData: [],
  },
})
