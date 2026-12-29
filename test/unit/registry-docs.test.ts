import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { generateRegistryDocs } from '../../scripts/registry-docs'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'registry-docs-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'demo/.docs')
  const output = join(root, 'public')
  mkdirSync(join(source, 'examples'), { recursive: true })
  writeFileSync(join(source, 'index.md'), 'Demo\n')
  return { root, source, output }
}

it('embeds the same example on the script page and a guide with their own fence titles', () => {
  const { root, source, output } = fixture()
  mkdirSync(join(source, 'guides'))
  writeFileSync(join(source, 'examples/load.vue'), '<template>Demo</template>\n')
  writeFileSync(join(source, 'index.md'), '<<< examples/load.vue [App.vue]\n')
  writeFileSync(join(source, 'guides/1.start.md'), '<<< examples/load.vue\n')
  generateRegistryDocs(root, ['demo'], output)
  expect(readFileSync(join(output, 'demo/index.md'), 'utf8')).toContain('```vue [App.vue]\n<template>Demo</template>\n```')
  expect(readFileSync(join(output, 'demo/1.guides/1.start.md'), 'utf8')).toContain('```vue\n<template>Demo</template>\n```')
})

it('removes obsolete generated pages without deleting other content', () => {
  const { root, output } = fixture()
  generateRegistryDocs(root, ['demo'], output)
  const page = join(output, 'demo.md')
  expect(existsSync(page)).toBe(true)
  writeFileSync(join(output, 'about.md'), 'About')
  generateRegistryDocs(root, [], output)
  expect(existsSync(page)).toBe(false)
  expect(existsSync(join(output, 'about.md'))).toBe(true)
})

it.each(['examples/missing.ts', 'examples/../index.md'])('reports invalid embeds with their page and example path: %s', (path) => {
  const { root, source, output } = fixture()
  writeFileSync(join(source, 'index.md'), `<<< ${path}\n`)
  expect(() => generateRegistryDocs(root, ['demo'], output)).toThrow(`demo/.docs/index.md: ${path}`)
})
