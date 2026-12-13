import type { Nuxt } from '@nuxt/schema'
import { addServerTemplate, addTypeTemplate, getNitroVersion } from '@nuxt/kit'

const NITRO_SERVER_BUILDER_RE = /(?:^|[\\/])(?:@nuxt\/)?nitro(?:pack|-v3)?-server(?:$|[\\/.])/

/**
 * The Nitro major the configured server builder runs on, or `undefined` when it
 * does not run on Nitro (e.g. `@nuxt/vite-server`).
 */
export function getServerNitroVersion(nuxt: Nuxt): 2 | 3 | undefined {
  const builder = nuxt.options.server?.builder
  if (builder !== undefined && !(typeof builder === 'string' && NITRO_SERVER_BUILDER_RE.test(builder)))
    return
  const nitroVersion = getNitroVersion(nuxt)
  if (nitroVersion === 2 || nitroVersion === 3)
    return nitroVersion
}

/**
 * Registers the Nitro runtime helpers as `#nuxt-scripts/nitro` and returns the
 * Nitro major they target, or registers nothing and returns `undefined` when
 * the server builder does not run on Nitro.
 */
export function setupNitroRuntimeCompatibility(nuxt: Nuxt): 2 | 3 | undefined {
  const nitroVersion = getServerNitroVersion(nuxt)
  if (!nitroVersion)
    return

  const runtime = nitroVersion === 3
    ? `export { useNitroApp } from 'nitro/app'\nexport { defineCachedFunction } from 'nitro/cache'\n`
    : `export { useNitroApp, defineCachedFunction } from 'nitropack/runtime'\n`
  addServerTemplate({
    filename: '#nuxt-scripts/nitro',
    getContents: () => runtime,
  })

  const declaration = addTypeTemplate({
    filename: 'types/nuxt-scripts-nitro.d.ts',
    getContents: () => `declare module '#nuxt-scripts/nitro' {\n${runtime}\n}\n`,
  }, { nitro: true, node: true, nuxt: true })
  nuxt.hook('prepare:types', ({ serverReferences, serverTsConfig }) => {
    serverReferences.push({ path: declaration.dst })
    serverTsConfig.files ||= []
    serverTsConfig.files.push(declaration.dst)
  })
  return nitroVersion
}
