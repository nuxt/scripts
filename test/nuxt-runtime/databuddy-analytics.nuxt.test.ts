import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScript } from '../../packages/script/src/runtime/composables/useScript'
import { useScriptDatabuddyAnalytics } from '../../packages/script/src/runtime/registry/databuddy-analytics'

vi.mock('../../packages/script/src/runtime/composables/useScript', async importOriginal => ({
  ...await importOriginal<Record<string, unknown>>(),
  useScript: vi.fn(() => ({ proxy: {}, status: 'awaitingLoad' })),
}))

describe('databuddy analytics', () => {
  beforeEach(() => {
    delete (window as any).databuddyConfig
  })

  it('sets window.databuddyConfig before the script loads', () => {
    useScriptDatabuddyAnalytics({ clientId: 'demo-client', apiUrl: 'https://api.example.com', trackSessions: true })
    const options = vi.mocked(useScript).mock.calls.at(-1)?.[1] as any
    options.beforeInit()
    expect((window as any).databuddyConfig).toEqual({
      clientId: 'demo-client',
      apiUrl: 'https://api.example.com',
      trackSessions: true,
    })
  })

  it('copies explicit tracking opt-outs into window.databuddyConfig', () => {
    useScriptDatabuddyAnalytics({
      clientId: 'demo-client',
      trackScreenViews: false,
      trackPerformance: false,
      trackSessions: false,
    })
    const options = vi.mocked(useScript).mock.calls.at(-1)?.[1] as any
    options.beforeInit()
    expect((window as any).databuddyConfig).toEqual({
      clientId: 'demo-client',
      trackScreenViews: false,
      trackPerformance: false,
      trackSessions: false,
    })
  })

  it('keeps a window.databuddyConfig the caller set in beforeInit', () => {
    useScriptDatabuddyAnalytics({
      clientId: 'demo-client',
      scriptOptions: {
        beforeInit: () => {
          (window as any).databuddyConfig = { disabled: true }
        },
      },
    })
    const options = vi.mocked(useScript).mock.calls.at(-1)?.[1] as any
    options.beforeInit()
    expect((window as any).databuddyConfig).toEqual({ disabled: true, clientId: 'demo-client' })
  })
})
