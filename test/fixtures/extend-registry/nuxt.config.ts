import { defineNuxtConfig } from 'nuxt/config'
import { createResolver } from '@nuxt/kit'

const { resolve } = createResolver(import.meta.url)

export default defineNuxtConfig({
  modules: [
    '@nuxt/scripts',
  ],

  devtools: {
    enabled: true,
  },

  compatibilityDate: '2024-11-12',

  hooks: {
    'scripts:registry': function (registry) {
      registry.push({
        category: 'custom',
        label: 'My Custom Script',
        import: {
          name: 'useScriptMyCustomScript',
          from: resolve('./scripts/my-custom-script'),
        },
      })
      // A vendor-style entry: a registry key, env var defaults and a server handler.
      registry.push({
        // `registryKey` is typed as a core key, so a new key needs a cast.
        registryKey: 'myCommunityScript' as any,
        category: 'custom',
        label: 'My Community Script',
        envDefaults: { siteId: '' },
        serverHandlers: [{ route: '/_scripts/my-community-script/config', handler: resolve('./server/community-config') }],
      })
    },
  },

  scripts: {
    registry: {
      // Infrastructure only: registers the server handler and runtime config.
      myCommunityScript: { trigger: false },
    },
  },
})
