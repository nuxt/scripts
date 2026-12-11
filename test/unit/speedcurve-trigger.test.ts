/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScript } from '../../packages/script/src/runtime/composables/useScript'
import { useScriptSpeedCurve } from '../../packages/script/src/runtime/registry/speedcurve'

vi.mock('nuxt/app', () => ({
  useHead: vi.fn(),
  useRouter: () => ({
    beforeEach: vi.fn(),
    afterEach: vi.fn(),
  }),
  useNuxtApp: () => ({
    hook: vi.fn(),
    payload: { serverRendered: true },
  }),
  useRuntimeConfig: () => ({
    public: { 'scripts': {}, 'nuxt-scripts': {} },
  }),
  createError: (e: any) => new Error(e.message),
  injectHead: vi.fn(),
  onNuxtReady: vi.fn(),
}))

vi.mock('../../packages/script/src/runtime/composables/useScript', async importOriginal => ({
  ...await importOriginal<Record<string, unknown>>(),
  useScript: vi.fn(() => ({ proxy: {}, status: 'awaitingLoad' })),
}))

vi.mock('#build/nuxt-scripts-snippets', () => ({
  speedcurveLuxSnippet: '',
}))

function trigger() {
  return (vi.mocked(useScript).mock.calls.at(-1)?.[1] as any)?.trigger
}

describe('useScriptSpeedCurve trigger', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads on the client by default', () => {
    useScriptSpeedCurve({ id: 'TEST_ID' })
    expect(trigger()).toBe('client')
  })

  it('honors a trigger passed by the caller', () => {
    useScriptSpeedCurve({
      id: 'TEST_ID',
      scriptOptions: { trigger: 'manual' },
    })
    expect(trigger()).toBe('manual')

    const consent = Promise.resolve()
    useScriptSpeedCurve({
      id: 'TEST_ID',
      scriptOptions: { trigger: consent },
    })
    expect(trigger()).toBe(consent)
  })

  it('loads a server trigger on the client so the LUX config applies first', () => {
    useScriptSpeedCurve({
      id: 'TEST_ID',
      scriptOptions: { trigger: 'server' },
    })
    expect(trigger()).toBe('client')
  })
})
