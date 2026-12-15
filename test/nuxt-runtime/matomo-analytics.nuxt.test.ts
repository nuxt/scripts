import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScriptMatomoAnalytics } from '../../packages/script/src/runtime/registry/matomo-analytics'

const mocks = vi.hoisted(() => ({ definition: undefined as any }))
vi.mock('../../packages/script/src/runtime/utils', () => ({
  useRegistryScript: (_key: string, factory: (options: any) => any, options: any) => {
    mocks.definition = factory(options)
    return {
      proxy: { _paq: [] },
    }
  },
}))

function siteId() {
  return (window as any)._paq.find((row: unknown[]) => row[0] === 'setSiteId')
}

describe('matomo analytics', () => {
  beforeEach(() => {
    delete (window as any)._paq
  })

  it.each([
    { name: 'omitted', siteId: undefined },
    { name: 'empty', siteId: '' },
  ])('falls back to site ID 1 when siteId is $name', ({ siteId: value }) => {
    useScriptMatomoAnalytics({ matomoUrl: 'https://matomo.example.com', siteId: value, watch: false })
    mocks.definition.clientInit()
    expect(siteId()).toEqual(['setSiteId', '1'])
  })

  it('passes an explicit siteId as a string', () => {
    useScriptMatomoAnalytics({ matomoUrl: 'https://matomo.example.com', siteId: 2, watch: false })
    mocks.definition.clientInit()
    expect(siteId()).toEqual(['setSiteId', '2'])
  })
})
