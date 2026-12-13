import { defineEventHandler, useRuntimeConfig } from 'nuxt/server'

// Returns the site ID that a runtime env var sets through `envDefaults`.
export default defineEventHandler(() => {
  const scripts = useRuntimeConfig().public.scripts as Record<string, { siteId?: string }> | undefined
  return { siteId: scripts?.myCommunityScript?.siteId ?? null }
})
