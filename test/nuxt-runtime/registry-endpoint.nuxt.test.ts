import { mountSuspended } from '@nuxt/test-utils/runtime'
import { useRuntimeConfig } from 'nuxt/app'
import { describe, expect, it } from 'vitest'
import { requireRegistryEndpoint } from '../../packages/script/src/runtime/utils'

async function withEndpoints(endpoints: Record<string, boolean>, run: () => void) {
  await mountSuspended({
    setup() {
      const runtime = useRuntimeConfig()
      const original = runtime.public['nuxt-scripts']
      runtime.public['nuxt-scripts'] = { endpoints } as any
      try {
        run()
      }
      finally {
        runtime.public['nuxt-scripts'] = original
      }
      return () => null
    },
  })
}

describe('registry endpoint check', () => {
  it('asks for the registry entry when it is not configured', async () => {
    await withEndpoints({}, () => {
      expect(() => requireRegistryEndpoint('ScriptXEmbed', 'xEmbed')).toThrow('ScriptXEmbed requires `scripts.registry.xEmbed` to be enabled in nuxt.config')
    })
  })

  it('names Nitro when the endpoint is configured but not registered', async () => {
    await withEndpoints({ xEmbed: false }, () => {
      expect(() => requireRegistryEndpoint('ScriptXEmbed', 'xEmbed')).toThrow('ScriptXEmbed needs the `xEmbed` server endpoint, which is not registered without Nitro.')
    })
  })
})
