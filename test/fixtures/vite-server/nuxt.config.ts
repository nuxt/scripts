import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
  modules: [
    '@nuxt/scripts',
  ],

  server: {
    builder: 'vite',
  },

  scripts: {
    registry: {
      plausibleAnalytics: { domain: 'example.com', proxy: true },
      xEmbed: {},
    },
  },

  compatibilityDate: '2024-07-05',
})
