import { expect, it } from 'vitest'
import { getScriptExamples } from '../../packages/devtools-app/utils/examples'
import { getDevtoolsRegistry } from '../../scripts/devtools-registry'

it('links scripts by registry key and folder even when the product name differs', async () => {
  const registry = await getDevtoolsRegistry()
  expect(registry.find(script => script.registryKey === 'ahrefsAnalytics')).toMatchObject({
    label: 'Ahrefs Web Analytics',
    docs: 'https://scripts.nuxt.com/scripts/ahrefs-analytics',
    capabilities: { bundle: true, proxy: true },
    defaults: { bundle: true, proxy: false },
  })
  expect(registry.find(script => script.registryKey === 'maplibre')).toMatchObject({
    label: 'MapLibre GL JS',
    docs: 'https://scripts.nuxt.com/scripts/maplibre',
    src: false,
  })
})

it('links ordered guides using their published paths and titles', async () => {
  const leaflet = (await getDevtoolsRegistry()).find(script => script.registryKey === 'leaflet')
  expect(leaflet?.guides[0]).toEqual({
    title: 'Example: Pickup Locator',
    href: 'https://scripts.nuxt.com/scripts/leaflet/guides/pickup-locator',
  })
})

it('loads copyable TypeScript and Vue examples for the selected script', async () => {
  const ahrefs = getScriptExamples('ahrefs-analytics')
  const leaflet = getScriptExamples('leaflet')
  await expect(ahrefs['track-signup.ts']!()).resolves.toContain('useScriptAhrefsAnalytics(')
  await expect(leaflet['pickup-locator.vue']!()).resolves.toContain('<template>')
  expect(ahrefs['pickup-locator.vue']).toBeUndefined()
})
