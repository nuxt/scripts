import type { Nuxt } from '@nuxt/schema'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $fetch } from 'ofetch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupPublicAssetStrategy } from '../../packages/script/src/assets'
import { NuxtScriptBundleTransformer } from '../../packages/script/src/plugins/transform'
import { runTransform } from '../utils/unplugin'

const { addDevServerHandler, hook, useNuxt } = vi.hoisted(() => ({
  addDevServerHandler: vi.fn(),
  hook: vi.fn(),
  useNuxt: vi.fn(),
}))

vi.mock('../../packages/script/node_modules/@nuxt/kit', async original => ({
  ...await original<typeof import('@nuxt/kit')>(),
  addDevServerHandler,
  extendRouteRules: vi.fn(),
  useNuxt,
}))

describe('public script assets', () => {
  beforeEach(() => {
    useNuxt.mockReturnValue({
      options: { dev: true, buildDir: '/tmp/nuxt-scripts-assets' },
      hook,
    })
  })

  afterEach(() => {
    addDevServerHandler.mockClear()
    hook.mockClear()
  })

  it('serves bundled bytes as a JavaScript Web response', async () => {
    const { renderedScript } = setupPublicAssetStrategy('/_scripts/assets')
    const content = Buffer.from('window.bundled = "✓"')
    renderedScript.set('example.js', { content, size: 1, src: 'https://example.com/sdk.js' })
    const { handler } = addDevServerHandler.mock.calls[0]![0]
    const response = await handler({ path: '/example.js?cache=1' })

    expect(response).toBeInstanceOf(Response)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/javascript; charset=utf-8')
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content)
    renderedScript.clear()
  })

  it('serves the script emitted by a transform under a nested app base', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'nuxt-scripts-nested-'))
    const app = { baseURL: '/nested/' }
    useNuxt.mockReturnValue({
      options: {
        dev: true,
        rootDir,
        buildDir: join(rootDir, '.nuxt'),
        app,
      },
      hook,
    })
    const { renderedScript } = setupPublicAssetStrategy('/_scripts/assets')
    const content = 'window.bundled = true'
    const upstream = vi.spyOn($fetch, 'raw').mockResolvedValue(new Response(content))
    try {
      const nuxt = {
        options: {
          rootDir,
          buildDir: join(rootDir, '.nuxt'),
          app,
        },
        hooks: { hook },
      } as unknown as Nuxt
      const plugin = NuxtScriptBundleTransformer({ nuxt, renderedScript }).vite()
      const result = await runTransform(plugin, {
        id: 'app.js',
        code: `useScript('https://example.com/sdk.js', { bundle: true })`,
      })
      const path = result?.code.match(/\/nested\/_scripts\/assets\/[^']+\.js/)?.[0]
      expect(path).toBeDefined()
      const { handler, route } = addDevServerHandler.mock.calls[0]![0]
      expect(route).toBe('/nested/_scripts/assets/**')
      const response = await handler({ path })

      expect(response.status).toBe(200)
      expect(await response.text()).toBe(content)
    }
    finally {
      upstream.mockRestore()
      renderedScript.clear()
      await rm(rootDir, { recursive: true, force: true })
    }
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
    renderedScript.set('example.js', {
      content,
      size: 1,
      src: 'https://example.com/sdk.js',
      filename: 'example.js',
    })
    renderedScript.set('unnamed.js', { content, size: 1, src: 'https://example.com/unnamed.js' })
    renderedScript.set('failed.js', new Error('download failed'))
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
