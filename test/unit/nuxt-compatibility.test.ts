import { readFileSync } from 'node:fs'
import semver from 'semver'
import { describe, expect, it } from 'vitest'
import nuxtScripts from '../../packages/script/src/module'

const manifest = JSON.parse(readFileSync(new URL('../../packages/script/package.json', import.meta.url), 'utf8'))
const peerRange: string = manifest.peerDependencies.nuxt

describe('nuxt compatibility', () => {
  it.each(['4.7.0', '4.7.1', '5.0.0-alpha.0', '5.0.0', '5.1.0'])('accepts nuxt %s as a peer', (version) => {
    expect(semver.satisfies(version, peerRange)).toBe(true)
  })

  it.each(['4.6.0', '6.0.0-alpha.0'])('rejects nuxt %s as a peer', (version) => {
    expect(semver.satisfies(version, peerRange)).toBe(false)
  })

  it('matches the module compatibility range', async () => {
    const meta = await nuxtScripts.getMeta?.()
    expect(meta?.compatibility?.nuxt).toBe(peerRange)
  })
})
