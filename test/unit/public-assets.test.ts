import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setupPublicAssetStrategy } from '../../packages/script/src/assets'

const { addDevServerHandler, hook } = vi.hoisted(() => ({
  addDevServerHandler: vi.fn(),
  hook: vi.fn(),
}))

vi.mock('../../packages/script/node_modules/@nuxt/kit', () => ({
  addDevServerHandler,
  extendRouteRules: vi.fn(),
  tryUseNuxt: () => undefined,
  useNuxt: () => ({
    options: { dev: true, buildDir: '/tmp/nuxt-scripts-assets' },
    hook,
  }),
}))

describe('public script assets', () => {
  afterEach(() => {
    addDevServerHandler.mockClear()
    hook.mockClear()
  })

  it('serves bundled bytes as a JavaScript Web response', async () => {
    const { renderedScript } = setupPublicAssetStrategy('/_scripts/assets')
    const content = Buffer.from('window.bundled = "✓"')
    renderedScript.set('/_scripts/assets/example.js', { content, size: 1, src: 'https://example.com/sdk.js' })
    const { handler } = addDevServerHandler.mock.calls[0]![0]
    const response = await handler({ path: '/example.js?cache=1' })

    expect(response).toBeInstanceOf(Response)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/javascript; charset=utf-8')
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content)
    renderedScript.clear()
  })

  it('returns 404 for an unknown script', async () => {
    const { renderedScript } = setupPublicAssetStrategy('/_scripts/assets')
    renderedScript.clear()
    const { handler } = addDevServerHandler.mock.calls[0]![0]
    const response = await handler({ path: '/missing.js' })

    expect(response).toBeInstanceOf(Response)
    expect(response.status).toBe(404)
  })

  it('writes bundled scripts into the Nitro public output', async () => {
    const { renderedScript } = setupPublicAssetStrategy('/_scripts/assets')
    const content = Buffer.from('window.bundled = true')
    renderedScript.set('/_scripts/assets/example.js', {
      content,
      size: 1,
      src: 'https://example.com/sdk.js',
      filename: 'example.js',
    })
    renderedScript.set('/_scripts/assets/unnamed.js', { content, size: 1, src: 'https://example.com/unnamed.js' })
    renderedScript.set('/_scripts/assets/failed.js', new Error('download failed'))
    const publicDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-public-'))
    try {
      const [, writePublicAssets] = hook.mock.calls.find(([name]) => name === 'nitro:build:public-assets')!
      await writePublicAssets({
        options: {
          output: { publicDir },
        },
      })

      expect(await readdir(join(publicDir, '_scripts/assets'))).toEqual(['example.js'])
      expect((await stat(join(publicDir, '_scripts/assets/example.js'))).size).toBe(content.length)
    }
    finally {
      renderedScript.clear()
      await rm(publicDir, { recursive: true, force: true })
    }
  })
})
