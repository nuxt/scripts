import { addTemplate } from '@nuxt/kit'
import { resolve } from 'pathe'
import { getDevtoolsRegistry } from '../../scripts/devtools-registry'

export default defineNuxtConfig({
  ssr: false,

  modules: [
    function scriptRegistry() {
      addTemplate({
        filename: 'scripts-registry.json',
        write: true,
        getContents: async () => JSON.stringify(await getDevtoolsRegistry()),
      })
    },
    '@nuxt/fonts',
    '@nuxt/ui',
  ],

  scripts: false,

  css: [resolve(import.meta.dirname, 'assets/css/global.css')],

  fonts: {
    families: [
      { name: 'Hubot Sans' },
    ],
  },

  imports: {
    autoImport: true,
  },

  devtools: {
    enabled: false,
  },

  compatibilityDate: '2026-03-13',

  nitro: {
    prerender: {
      routes: [
        '/',
        '/first-party',
        '/registry',
        '/docs',
      ],
    },
    output: {
      publicDir: resolve(import.meta.dirname, './client'),
    },
  },

  vite: {
    optimizeDeps: {
      include: [
        '@vueuse/core',
        '@nuxt/devtools-kit/iframe-client',
        'shiki/core',
        'shiki/engine/javascript',
        '@shikijs/langs/xml',
        '@shikijs/langs/json',
        '@shikijs/langs/js',
        '@shikijs/themes/vitesse-light',
        '@shikijs/themes/vitesse-dark',
      ],
      exclude: ['jiti'],
    },
    resolve: {
      alias: {
        jiti: 'data:text/javascript,export default () => {}',
      },
    },
  },

  app: {
    baseURL: '/__nuxt-scripts',
  },
})
