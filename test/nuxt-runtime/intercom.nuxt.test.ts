import { mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ScriptIntercom from '../../packages/script/src/runtime/components/ScriptIntercom.vue'

const mocks = vi.hoisted(() => ({
  useScriptIntercom: vi.fn(),
  useScriptTriggerElement: vi.fn(() => () => {}),
}))

vi.mock('../../packages/script/src/runtime/composables/useScriptTriggerElement', () => ({
  useScriptTriggerElement: mocks.useScriptTriggerElement,
}))

vi.mock('../../packages/script/src/runtime/registry/intercom', () => ({
  useScriptIntercom: mocks.useScriptIntercom,
}))

describe('intercom component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.useScriptIntercom.mockReturnValue({
      status: { __v_isRef: true, value: 'awaitingLoad' },
      onLoaded: vi.fn(),
    })
  })

  it('forwards the api-base prop as api_base', async () => {
    await mountSuspended(ScriptIntercom, {
      props: {
        appId: 'abc123',
        apiBase: 'https://api-iam.eu.intercom.io',
      },
    })

    const options = mocks.useScriptIntercom.mock.calls[0]![0]
    expect(options).toMatchObject({ app_id: 'abc123', api_base: 'https://api-iam.eu.intercom.io' })
    expect(options).not.toHaveProperty('app_base')
  })
})
