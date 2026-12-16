import semver from 'semver'
import { describe, expect, it } from 'vitest'
import manifest from '../../packages/script/package.json' with { type: 'json' }
import nuxtScripts from '../../packages/script/src/module'

const peerRange = manifest.peerDependencies.nuxt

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
