import { copyFile, glob, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, matchesGlob, relative, resolve } from 'node:path'
import { builder } from '@nuxt/module-builder/tsdown'
import { minifySync } from 'rolldown/utils'
import { defineConfig } from 'tsdown'

const runtimeSource = join(import.meta.dirname, 'src/runtime')
const definitionFiles = 'registry/*/{script,logo}'

export default defineConfig({
  hooks: {
    'build:prepare': () => copyFile(new URL('../../README.md', import.meta.url), new URL('./README.md', import.meta.url)),
    'build:done': async ({ options }) => {
      const runtime = join(options.outDir, 'runtime')
      // The module builder also copies every runtime source. Drop the bundled
      // copies but keep registry.generated.d.ts for the public input types.
      for await (const file of glob(['registry.generated.js', `${definitionFiles}.{js,d.ts}`], { cwd: runtime }))
        await rm(join(runtime, file))

      // Keep field docs in declarations and the docs API. Strip comments from JS.
      for await (const file of glob('registry/*/{index,schema}.js', { cwd: runtime })) {
        const path = join(runtime, file)
        const { code, errors } = minifySync(path, await readFile(path, 'utf8'), {
          compress: false,
          mangle: false,
          codegen: { removeWhitespace: false },
        })
        if (errors.length)
          throw errors[0]
        await writeFile(path, code)
      }
    },
  },
  plugins: [
    {
      name: 'bundle-script-definitions',
      // Resolve build-only imports before the module builder externalizes
      // runtime files. Composables and their dev schemas stay independent.
      resolveId(id, importer) {
        if (!importer || !id.startsWith('.'))
          return
        const path = resolve(dirname(importer), id)
        const file = relative(runtimeSource, path)
        if (file === 'registry.generated.ts' || matchesGlob(file, `${definitionFiles}.ts`))
          return path
      },
    },
    builder({
      entries: [
        './src/registry',
        './src/stats',
        './src/types-source',
      ],
      externals: [
        'nitropack',
        'h3',
        'vue-router',
        '@vue/runtime-core',
        '@unhead/schema',
        'knitwork',
        'esbuild',
        'unimport',
        '#nuxt-scripts/types',
        '#nuxt-scripts/utils',
        '@nuxt/devtools-kit',
      ],
    }),
  ],
})
