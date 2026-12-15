import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScriptGoogleTagManager } from '../../packages/script/src/runtime/registry/google-tag-manager'

const mocks = vi.hoisted(() => ({
  definition: undefined as any,
}))

vi.mock('#nuxt-scripts/utils', () => ({
  useRegistryScript: (_key: string, factory: (o: any) => any, options: any) => {
    mocks.definition = factory(options)
    return {}
  },
}))

describe('google tag manager data layer name', () => {
  beforeEach(() => {
    delete (window as any).dataLayer
    delete (window as any).myLayer
  })

  it.each([
    [
      'dataLayer',
      { dataLayer: 'myLayer' },
    ],
    [
      'l',
      { l: 'myLayer' },
    ],
  ])('passes a data layer renamed through %s to gtm.js as l', (_option, rename) => {
    useScriptGoogleTagManager({ id: 'GTM-XXXX', ...rename })
    const src = new URL(mocks.definition.scriptInput.src)
    expect(src.searchParams.get('l')).toBe('myLayer')
    expect(src.searchParams.has('gtm_data_layer')).toBe(false)

    mocks.definition.clientInit()
    expect((window as any).myLayer).toContainEqual(expect.objectContaining({ event: 'gtm.js' }))
    expect((window as any).dataLayer).toBeUndefined()
  })

  it('keeps the default gtm.js src when the data layer is not renamed', () => {
    useScriptGoogleTagManager({ id: 'GTM-XXXX' })
    expect(mocks.definition.scriptInput.src).toBe('https://www.googletagmanager.com/gtm.js?id=GTM-XXXX')

    mocks.definition.clientInit()
    expect((window as any).dataLayer).toContainEqual(expect.objectContaining({ event: 'gtm.js' }))
  })
})
