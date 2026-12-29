import { expect, it } from 'vitest'
import { registry, registryMeta } from '../../packages/script/src/registry'

it('isolates proxy changes made by a registry hook from other Nuxt apps', async () => {
  const first = (await registry()).find(script => script.registryKey === 'googleAnalytics')!
  if (typeof first.proxy !== 'object')
    throw new Error('Expected Google Analytics proxy settings')
  first.proxy.domains.push('custom.example')

  const second = (await registry()).find(script => script.registryKey === 'googleAnalytics')!
  expect(typeof second.proxy === 'object' && second.proxy.domains).not.toContain('custom.example')
})

it('shows the target privacy preset for a proxy alias in the docs', () => {
  const adsense = registryMeta.find(script => script.key === 'googleAdsense')!
  expect(adsense.privacy).toMatchObject({ ip: true, userAgent: false, hardware: true })
})
