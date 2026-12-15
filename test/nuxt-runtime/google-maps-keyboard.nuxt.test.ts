import { mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import ScriptGoogleMaps from '../../packages/script/src/runtime/components/GoogleMaps/ScriptGoogleMaps.vue'

const mocks = vi.hoisted(() => ({
  useScriptGoogleMaps: vi.fn(),
}))

vi.mock('#nuxt-scripts/registry/google-maps', () => ({
  useScriptGoogleMaps: mocks.useScriptGoogleMaps,
}))

function settle(trigger: Promise<boolean>) {
  return Promise.race([
    trigger,
    new Promise(resolve => setTimeout(resolve, 50, 'pending')),
  ])
}

describe('scriptGoogleMaps keyboard access', () => {
  const status = ref('awaitingLoad')

  beforeEach(() => {
    vi.clearAllMocks()
    status.value = 'awaitingLoad'
    mocks.useScriptGoogleMaps.mockReturnValue({
      status,
      load: vi.fn(),
      onLoaded: vi.fn(),
    })
  })

  function capturedTrigger() {
    return mocks.useScriptGoogleMaps.mock.calls[0]![0].scriptOptions.trigger as Promise<boolean>
  }

  it.each(['Enter', ' '])('loads the map when the focused facade receives %j', async (key) => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: { apiKey: 'test-key' },
    })

    expect(wrapper.attributes('tabindex')).toBe('0')
    expect(wrapper.attributes('role')).toBe('button')

    await wrapper.trigger('keydown', { key })

    expect(await settle(capturedTrigger())).toBe(true)
  })

  it('ignores other keys', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: { apiKey: 'test-key' },
    })

    await wrapper.trigger('keydown', { key: 'Tab' })

    expect(await settle(capturedTrigger())).toBe('pending')
  })

  it('leaves the tab order once the map loads', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: { apiKey: 'test-key' },
    })

    status.value = 'loaded'
    await wrapper.vm.$nextTick()

    expect(wrapper.attributes('tabindex')).toBeUndefined()
    expect(wrapper.attributes('role')).toBe('application')
  })

  it('stays out of the tab order for a visibility trigger', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: { apiKey: 'test-key', trigger: 'visible' },
    })

    expect(wrapper.attributes('tabindex')).toBeUndefined()
  })

  it('stays out of the tab order when the only trigger name is empty', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: {
        apiKey: 'test-key',
        trigger: [''],
      },
    })

    expect(wrapper.attributes('tabindex')).toBeUndefined()
    expect(wrapper.attributes('role')).toBe('application')
  })

  it('stays in the tab order when an empty trigger name sits beside an event', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: {
        apiKey: 'test-key',
        trigger: ['', 'mouseenter'],
      },
    })

    expect(wrapper.attributes('tabindex')).toBe('0')
    await wrapper.trigger('keydown', { key: 'Enter' })
    expect(await settle(capturedTrigger())).toBe(true)
  })

  it('stays out of the tab order when a visibility trigger wins over an event trigger', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: {
        apiKey: 'test-key',
        trigger: ['visible', 'mouseenter'],
      },
    })

    expect(wrapper.attributes('tabindex')).toBeUndefined()
    expect(wrapper.attributes('role')).toBe('application')
  })

  it('leaves keys from slot controls to those controls', async () => {
    const wrapper = await mountSuspended(ScriptGoogleMaps, {
      props: { apiKey: 'test-key', trigger: 'click' },
      slots: {
        awaitingLoad: () => h('input', { type: 'text' }),
      },
    })

    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    wrapper.find('input').element.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
    expect(await settle(capturedTrigger())).toBe('pending')
  })
})
