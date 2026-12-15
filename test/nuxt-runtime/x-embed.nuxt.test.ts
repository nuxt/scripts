import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import ScriptXEmbed from '../../packages/script/src/runtime/components/ScriptXEmbed.vue'

// Shape returned by the syndication API for a deleted or protected post.
const TOMBSTONE = {
  __typename: 'TweetTombstone',
  tombstone: {
    text: { text: 'This Post is from an account that no longer exists.', entities: [], rtl: false },
  },
}

registerEndpoint('/test-x/tombstone', () => TOMBSTONE)
registerEndpoint('/test-x/empty', () => ({}))

describe('scriptXEmbed', () => {
  it.each([
    ['a tombstone', 'tombstone', '21'],
    ['an empty body', 'empty', '22'],
  ])('renders the error slot for %s', async (_label, path, tweetId) => {
    const wrapper = await mountSuspended(ScriptXEmbed, {
      props: { tweetId, apiEndpoint: `/test-x/${path}` },
      slots: {
        default: () => h('p', 'tweet'),
        error: () => h('p', 'not found'),
      },
    })

    await vi.waitFor(() => expect(wrapper.text()).toBe('not found'))
  })
})
