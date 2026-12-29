import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getCapabilities, registry, resolveCapabilities } from '@nuxt/scripts/registry'
import { discoverScripts } from './registry-discovery.ts'

const registryDir = join(import.meta.dirname, '../packages/script/src/runtime/registry')
const guideTitle = /^title:(.+)$/m
const orderPrefix = /^\d+\./

// Only the optional DevTools app needs this view. Keep factories, schemas,
// server handlers and measurement data out of its browser bundle.
export async function getDevtoolsRegistry() {
  const scripts = await registry()
  return discoverScripts(registryDir).map(({ key, slug }) => {
    const script = scripts.find(entry => entry.registryKey === key)
    if (!script)
      throw new Error(`Rebuild @nuxt/scripts to include ${slug} in DevTools.`)
    const docsDir = join(registryDir, slug, '.docs')
    const docs = existsSync(join(docsDir, 'index.md')) ? `https://scripts.nuxt.com/scripts/${slug}` : undefined
    const guides = docs
      ? globSync('guides/*.md', { cwd: docsDir })
          .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
          .map((file) => {
            const source = readFileSync(join(docsDir, file), 'utf8')
            const name = file.slice('guides/'.length, -3).replace(orderPrefix, '')
            const title = guideTitle.exec(source)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2') || name
            return { title, href: `${docs}/guides/${name}` }
          })
      : []
    return {
      registryKey: key,
      slug,
      label: script.label,
      category: script.category,
      logo: script.logo,
      src: script.src,
      capabilities: getCapabilities(script),
      defaults: resolveCapabilities(script),
      docs,
      guides,
    }
  })
}
