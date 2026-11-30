import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { setupPublicAssetStrategy } from '../../packages/script/src/assets'

const { hook } = vi.hoisted(() => ({ hook: vi.fn() }))

vi.mock('../../packages/script/node_modules/@nuxt/kit', () => ({
  addDevServerHandler: vi.fn(),
  tryUseNuxt: () => undefined,
  useNuxt: () => ({ options: { dev: false, buildDir: '/tmp/nuxt-scripts-assets' }, hook }),
}))

it('writes bundled scripts to the public output before build:done', async () => {
  const publicDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-public-'))
  const assetsBaseURL = '/custom-scripts/assets'
  const content = Buffer.from('window.bundled = true')
  const { renderedScript } = setupPublicAssetStrategy(assetsBaseURL)
  renderedScript.set(`${assetsBaseURL}/example.js`, { content, size: content.length / 1024, src: 'https://example.com/sdk.js', filename: 'example.js' })
  renderedScript.set(`${assetsBaseURL}/failed.js`, new Error('download failed'))

  try {
    const writePublicAssets = hook.mock.calls.find(([name]) => name === 'nitro:build:public-assets')?.[1]
    await writePublicAssets?.({ options: { output: { publicDir } } })
    expect(await readFile(join(publicDir, assetsBaseURL, 'example.js'))).toEqual(content)
    await expect(readFile(join(publicDir, assetsBaseURL, 'failed.js'))).rejects.toMatchObject({ code: 'ENOENT' })
  }
  finally {
    renderedScript.clear()
    await rm(publicDir, { recursive: true, force: true })
  }
})
