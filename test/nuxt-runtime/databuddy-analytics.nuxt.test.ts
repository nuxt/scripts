import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useScript } from '../../packages/script/src/runtime/composables/useScript'
import { databuddyTrackerConfig, useScriptDatabuddyAnalytics } from '../../packages/script/src/runtime/registry/databuddy-analytics'

vi.mock('../../packages/script/src/runtime/composables/useScript', async importOriginal => ({
  ...await importOriginal<Record<string, unknown>>(),
  useScript: vi.fn(() => ({ proxy: {}, status: 'awaitingLoad' })),
}))

describe('databuddy analytics', () => {
  beforeEach(() => {
    delete (window as any).databuddyConfig
  })

  it('sets window.databuddyConfig before the script loads', () => {
    useScriptDatabuddyAnalytics({ clientId: 'demo-client', apiUrl: 'https://api.example.com', trackWebVitals: true })
    const options = vi.mocked(useScript).mock.calls.at(-1)?.[1] as any
    options.beforeInit()
    expect((window as any).databuddyConfig).toEqual({
      clientId: 'demo-client',
      apiUrl: 'https://api.example.com',
      trackWebVitals: true,
    })
  })

  it('copies explicit opt-outs into window.databuddyConfig', () => {
    useScriptDatabuddyAnalytics({ clientId: 'demo-client', trackInteractions: false, enableRetries: false })
    const options = vi.mocked(useScript).mock.calls.at(-1)?.[1] as any
    options.beforeInit()
    expect((window as any).databuddyConfig).toEqual({
      clientId: 'demo-client',
      trackInteractions: false,
      enableRetries: false,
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

  it('renders options as the data attributes the tracker reads', () => {
    useScriptDatabuddyAnalytics({
      clientId: 'demo-client',
      trackInteractions: false,
      samplingRate: 0.5,
      skipPaths: ['/admin/**'],
      maskPaths: ['/users/*'],
    })
    const input = vi.mocked(useScript).mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(input).toMatchObject({
      'src': 'https://cdn.databuddy.cc/databuddy.js',
      'data-client-id': 'demo-client',
      'data-track-interactions': 'false',
      'data-sampling-rate': '0.5',
      'data-skip-patterns': '["/admin/**"]',
      'data-mask-patterns': '["/users/*"]',
    })
  })

  it('drops deprecated options and turns enableBatching false into a batch of one', () => {
    expect(databuddyTrackerConfig({
      clientId: 'demo-client',
      trackSessions: true,
      trackPerformance: false,
      enableObservability: true,
      enableBatching: false,
    })).toEqual({ clientId: 'demo-client', batchSize: 1, batchTimeout: 0 })
  })

  it('keeps a caller disable from beforeInit over a static disabled false', () => {
    useScriptDatabuddyAnalytics({
      clientId: 'demo-client',
      disabled: false,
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

  it('drops usePixel behind a relative proxy apiUrl and keeps it for an absolute one', () => {
    expect(databuddyTrackerConfig({ clientId: 'c', apiUrl: '/_proxy/basket.databuddy.cc', usePixel: true }))
      .toEqual({ clientId: 'c', apiUrl: '/_proxy/basket.databuddy.cc' })
    expect(databuddyTrackerConfig({ clientId: 'c', apiUrl: 'https://basket.databuddy.cc', usePixel: true }))
      .toEqual({ clientId: 'c', apiUrl: 'https://basket.databuddy.cc', usePixel: true })
  })
})
