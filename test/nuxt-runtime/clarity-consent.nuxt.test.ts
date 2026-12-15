import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScriptClarity } from '../../packages/script/src/runtime/registry/clarity'

const mocks = vi.hoisted(() => ({
  definition: undefined as any,
}))

vi.mock('../../packages/script/src/runtime/utils', () => ({
  useRegistryScript: (_key: string, factory: (o: any) => any, options: any) => {
    mocks.definition = factory(options)
    return {
      proxy: {
        clarity: (...args: any[]) => window.clarity(...(args as [string])),
      },
    }
  },
}))

const denied = { ad_Storage: 'denied', analytics_Storage: 'denied' }

describe('clarity consent', () => {
  beforeEach(() => {
    // @ts-expect-error reset the global queue between tests
    delete window.clarity
  })

  it('sends an object defaultConsent through consentv2', () => {
    useScriptClarity({ id: 'abcdefghij', defaultConsent: denied })
    mocks.definition.clientInit()
    expect(window.clarity.q).toEqual([
      ['consentv2', denied],
    ])
  })

  it('keeps a boolean defaultConsent on the v1 consent call', () => {
    useScriptClarity({ id: 'abcdefghij', defaultConsent: false })
    mocks.definition.clientInit()
    expect(window.clarity.q).toEqual([
      ['consent', false],
    ])
  })

  it('sends an object consent.set() value through consentv2', () => {
    const { consent } = useScriptClarity({ id: 'abcdefghij' })
    mocks.definition.clientInit()
    consent.set(denied)
    consent.set(true)
    expect(window.clarity.q).toEqual([
      ['consentv2', denied],
      ['consent', true],
    ])
  })

  it('keeps a no-value consent.set() on the v1 grant call', () => {
    const { consent } = useScriptClarity({ id: 'abcdefghij' })
    mocks.definition.clientInit()
    // JavaScript callers can omit the value; Clarity's v1 `consent()` treats that as a grant.
    const set = consent.set as (value?: boolean) => void
    set()
    expect(window.clarity.q).toEqual([
      ['consent', undefined],
    ])
  })
})
