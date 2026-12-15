import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import ScriptVimeoPlayer from '../../packages/script/src/runtime/components/ScriptVimeoPlayer.vue'

const mocks = vi.hoisted(() => ({
  Player: vi.fn(function (this: any) {
    this.on = vi.fn()
    this.play = vi.fn()
  }),
}))

vi.mock('../../packages/script/src/runtime/composables/useScriptTriggerElement', () => ({
  useScriptTriggerElement: () => 'immediate',
}))

vi.mock('../../packages/script/src/runtime/registry/vimeo-player', () => ({
  useScriptVimeoPlayer: () => ({
    status: ref('loaded'),
    onLoaded: (cb: (api: any) => void) => cb({
      Vimeo: { Player: mocks.Player },
    }),
  }),
}))

registerEndpoint('https://vimeo.com/api/oembed.json', () => ({}))

function playerOptions() {
  return mocks.Player.mock.calls[0]![1]
}

describe('scriptVimeoPlayer', () => {
  beforeEach(() => {
    mocks.Player.mockClear()
  })

  it('enables do not track by default', async () => {
    await mountSuspended(ScriptVimeoPlayer, {
      props: { id: 331567154 },
    })

    expect(playerOptions()).toMatchObject({ id: 331567154, dnt: true })
  })

  it('lets vimeoOptions.dnt opt out', async () => {
    await mountSuspended(ScriptVimeoPlayer, {
      props: {
        id: 331567154,
        vimeoOptions: { dnt: false },
      },
    })

    expect(playerOptions()).toMatchObject({ id: 331567154, dnt: false })
  })
})
