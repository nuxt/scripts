import { mountSuspended } from '@nuxt/test-utils/runtime'
import { useRuntimeConfig } from 'nuxt/app'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ScriptPayPalButtons from '../../packages/script/src/runtime/components/ScriptPayPalButtons.vue'
import ScriptPayPalMessages from '../../packages/script/src/runtime/components/ScriptPayPalMessages.vue'

const mocks = vi.hoisted(() => ({
  createInstance: vi.fn(),
  useScriptPayPal: vi.fn(),
}))

vi.mock('../../packages/script/src/runtime/composables/useScriptTriggerElement', () => ({
  useScriptTriggerElement: () => () => {},
}))

vi.mock('../../packages/script/src/runtime/registry/paypal', () => ({
  useScriptPayPal: mocks.useScriptPayPal,
}))

describe('paypal components client ID', () => {
  let previousScripts: unknown

  beforeEach(() => {
    vi.clearAllMocks()
    const publicConfig = useRuntimeConfig().public as Record<string, any>
    previousScripts = publicConfig.scripts
    publicConfig.scripts = {
      ...publicConfig.scripts,
      paypal: { clientId: 'config-client-id' },
    }
    mocks.createInstance.mockResolvedValue({
      createPayPalMessages: () => ({}),
    })
    mocks.useScriptPayPal.mockReturnValue({
      status: { __v_isRef: true, value: 'loaded' },
      onLoaded: (cb: (api: unknown) => void) => cb({
        paypal: { createInstance: mocks.createInstance },
      }),
    })
  })

  afterEach(() => {
    (useRuntimeConfig().public as Record<string, any>).scripts = previousScripts
  })

  it.each([
    ['buttons', ScriptPayPalButtons],
    ['messages', ScriptPayPalMessages],
  ])('%s use the runtime config client ID when no prop is set', async (_name, component) => {
    await mountSuspended(component as any)

    expect(mocks.useScriptPayPal.mock.calls[0]![0].clientId).not.toBe('test')
    expect(mocks.createInstance).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'config-client-id' }))
  })

  it('prefers the client-id prop over runtime config', async () => {
    await mountSuspended(ScriptPayPalButtons, {
      props: { clientId: 'prop-client-id' },
    })

    expect(mocks.useScriptPayPal.mock.calls[0]![0].clientId).toBe('prop-client-id')
    expect(mocks.createInstance).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'prop-client-id' }))
  })
})
