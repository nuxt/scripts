import { fileURLToPath } from 'node:url'
import { registry } from '@nuxt/scripts/registry'
import { build } from 'vite'
import { expect, it } from 'vitest'

it('ships only the selected integration and its dependencies in production', { timeout: 30000 }, async () => {
  const entry = (await registry()).find(script => script.registryKey === 'plausibleAnalytics')!.import!
  const root = new URL('.', import.meta.resolve('@nuxt/scripts/registry'))
  const path = fileURLToPath(new URL(entry.from, root))
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    define: { 'import.meta.dev': 'false', 'import.meta.client': 'true', 'import.meta.server': 'false' },
    plugins: [{
      name: 'test-script-import',
      resolveId: id => id === 'virtual:entry' ? id : undefined,
      load: id => id === 'virtual:entry' ? `export { ${entry.name} } from ${JSON.stringify(path)}` : undefined,
    }],
    build: {
      write: false,
      minify: false,
      rolldownOptions: { input: 'virtual:entry', preserveEntrySignatures: 'strict', external: [/^nuxt\//, /^#build\//, /^@unhead\//, /^unhead\//, /^vue$/] },
    },
  })
  const modules = [result].flat().flatMap(output => output.output.flatMap(chunk =>
    chunk.type === 'chunk' ? Object.keys(chunk.modules).filter(id => chunk.modules[id]!.renderedLength) : []))
  expect(modules.some(id => id.includes('/plausible-analytics/'))).toBe(true)
  expect.soft(modules.filter(id => id.includes('/registry/') && !id.includes('/plausible-analytics/'))).toEqual([])
  expect(modules.filter(id => /\/valibot\/|\/npm-script-|\/schema\.js|\/registry[.-]/.test(id))).toEqual([])
})
