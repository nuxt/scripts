import type { AssetBundlerTransformerOptions } from '../../packages/script/src/plugins/transform'
import type { RegistryScript } from '../../packages/script/src/runtime/types'
import type { IntercomInput } from '~/src/runtime/registry/intercom'
import type { NpmInput } from '~/src/runtime/registry/npm'
import { $fetch } from 'ofetch'
import { hash } from 'ohash'
import { hasProtocol, joinURL, withBase } from 'ufo'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../../packages/script/src/logger'
import { NuxtScriptBundleTransformer } from '../../packages/script/src/plugins/transform'
import { registry } from '../../packages/script/src/registry'
import { runTransform } from '../utils/unplugin'

const ohash = (await vi.importActual<typeof import('ohash')>('ohash')).hash
vi.mock('ohash', async (og) => {
  const mod = (await og<typeof import('ohash')>())
  const mock = vi.fn(mod.hash)
  return {
    ...mod,
    hash: mock,
  }
})

// TODO re-enable
// vi.mock('ofetch', async (og) => {
//   const mod = (await og<typeof import('ofetch')>())
//   const mock = vi.fn(mod.$fetch)
//   return {
//     ...mod,
//     $fetch: mock,
//   }
// })

vi.mock('ufo', async (og) => {
  const mod = (await og<typeof import('ufo')>())
  const mock = vi.fn(mod.hasProtocol)
  return {
    ...mod,
    hasProtocol: mock,
  }
})

// Mock bundleStorage for cache invalidation tests
const mockBundleStorage: any = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  getItemRaw: vi.fn(),
  setItemRaw: vi.fn(),
  hasItem: vi.fn(),
}
vi.mock('../../packages/script/src/assets', () => ({
  bundleStorage: vi.fn(() => mockBundleStorage),
}))
vi.stubGlobal('fetch', vi.fn(() => {
  return Promise.resolve({
    arrayBuffer: vi.fn(() => Buffer.from('')),
    ok: true,
    headers: {
      get: vi.fn(),
    },
  })
}))

const mockNuxt = {
  options: {
    buildDir: '.nuxt',
    app: { baseURL: '/' },
    runtimeConfig: { app: {} },
  },
  hooks: {
    hook: vi.fn(),
  },
} as any

// we want to control normalizeScriptData() output
vi.mocked(hasProtocol).mockImplementation(() => true)
// hash receive a URL object, we want to mock it to return the pathname by default
vi.mocked(hash).mockImplementation(src => src.pathname)

async function transformId(id: string, code: string, options?: AssetBundlerTransformerOptions) {
  const plugin = NuxtScriptBundleTransformer({ ...options, nuxt: mockNuxt }).vite() as any
  // Goes through the declared filter, so a filter regression fails here rather than silently
  // shipping a plugin that never sees the files it should.
  const res = await runTransform(plugin, { id, code })
  return res?.code
}

async function transform(code: string | string[], options?: AssetBundlerTransformerOptions) {
  return transformId('file.js', Array.isArray(code)
    ? code.join('\n')
    : code, options)
}

describe('nuxtScriptTransformer', () => {
  it('string arg', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
    const code = await transform(
      `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
      bundle: true,
    })`,

    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)
  })

  it.each([
    [{ baseURL: '/nested/' }, {}, '/nested/_scripts/assets/'],
    [{ baseURL: '/nested/', cdnURL: 'https://cdn.example.com/' }, {}, 'https://cdn.example.com/_scripts/assets/'],
    [{ baseURL: '/nested/', cdnURL: 'https://cdn.example.com/' }, { cdnURL: 'https://runtime-cdn.example.com/' }, 'https://runtime-cdn.example.com/_scripts/assets/'],
  ])('uses the project asset URL outside Nuxt setup (%j)', async (app, runtimeApp, expected) => {
    const nuxt = { ...mockNuxt, options: { ...mockNuxt.options, app, runtimeConfig: { app: runtimeApp } } }
    const plugin = NuxtScriptBundleTransformer({ nuxt }).vite()
    const result = await runTransform(plugin, {
      id: 'file.js',
      code: `useScript('https://example.com/widget.js', { bundle: true })`,
    })

    expect(result?.code).toContain(expected)
  })

  it('options arg', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
    const code = await transform(
      `const instance = useScript({ defer: true, src: 'https://static.cloudflareinsights.com/beacon.min.js' }, {
      bundle: true,
    })`,

    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScript({ defer: true, src: '/_scripts/assets/e3b0c44298fc1c14.js' }, )"`)
  })

  it('keeps the original src when bundling is turned off', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const plain = await transform(
      `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
      bundle: true,
    })`,
      { bundle: false },
    )
    expect(plain).toMatchInlineSnapshot(`"const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', )"`)

    const registry = await transform(
      `const instance = useScriptFathomAnalytics({ site: '123' })`,
      {
        bundle: false,
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://cdn.usefathom.com/script.js'
              },
            },
            import: {
              name: 'useScriptFathomAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(registry).toBeUndefined()
    const message = '[Nuxt Scripts: Bundle Transformer] Bundling needs Nitro, so scripts load from their original URLs.'
    expect(warn.mock.calls).toEqual([
      [message],
      [message],
    ])
    warn.mockRestore()
  })

  it('leaves registry calls with runtime options alone when bundling is turned off', async () => {
    const plausible = (await registry()).find(script => script.registryKey === 'plausibleAnalytics') as Required<RegistryScript>
    const code = await transform(
      `const instance = useScriptPlausibleAnalytics({ scriptId: config.public.plausibleId })`,
      {
        bundle: false,
        scripts: [plausible],
      },
    )
    expect(code).toBeUndefined()
  })

  it('dynamic src is not transformed', async () => {
    const code = await transform(

      `const instance = useScript({ key: 'cloudflareAnalytics', src: \`https://static.cloudflareinsights.com/$\{123\}beacon.min.js\` })`,
    )
    expect(code).toMatchInlineSnapshot(`undefined`)
  })

  it('dynamic src with bundle option becomes unsupported', async () => {
    const code = await transform(

      `const instance = useScript(\`https://example.com/$\{version}.js\`, { bundle: true })`,
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScript(\`https://example.com/$\{version}.js\`, { bundle: 'unsupported' })"`)
  })

  it('supplied src integration is transformed - opt-in', async () => {
    const code = await transform(
      `const instance = useScriptFathomAnalytics({ src: 'https://cdn.fathom/custom.js' }, { bundle: true, })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://cdn.usefathom.com/script.js'
              },
            },
            import: {
              name: 'useScriptFathomAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptFathomAnalytics({ src: '/_scripts/assets/e3b0c44298fc1c14.js' }, )"`)
  })

  it('registry script with scriptOptions.bundle - correct usage', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'analytics')
    const code = await transform(
      `const instance = useScriptGoogleAnalytics({
        id: 'GA_MEASUREMENT_ID',
        scriptOptions: {
          bundle: true
        }
      })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://www.googletagmanager.com/gtag/js'
              },
            },
            import: {
              name: 'useScriptGoogleAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`
      "const instance = useScriptGoogleAnalytics({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' }, 
              id: 'GA_MEASUREMENT_ID',
              scriptOptions: {
                bundle: true
              }
            })"
    `)
  })

  it('registry script with top-level bundle also transforms', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'gtag/js')
    const code = await transform(
      `const instance = useScriptGoogleAnalytics({
        id: 'GA_MEASUREMENT_ID'
      }, {
        bundle: true
      })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://www.googletagmanager.com/gtag/js'
              },
            },
            import: {
              name: 'useScriptGoogleAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`
      "const instance = useScriptGoogleAnalytics({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' }, 
              id: 'GA_MEASUREMENT_ID'
            }, )"
    `)
  })

  describe('non-literal registry options', () => {
    const scripts = [
      {
        registryKey: 'googleAnalytics',
        bundle: {
          resolve() {
            return 'https://www.googletagmanager.com/gtag/js'
          },
        },
        import: {
          name: 'useScriptGoogleAnalytics',
          from: '',
        },
      },
    ] as any as Required<RegistryScript>[]
    const registryConfig = { googleAnalytics: { id: 'G-CONFIG' } }
    const message = '[Nuxt Scripts: Bundle Transformer] `useScriptGoogleAnalytics()` options are not an inline object, so the script loads from its original URL. Bundling needs inline options.'

    async function transformDev(code: string, options?: AssetBundlerTransformerOptions) {
      const nuxt = { ...mockNuxt, options: { ...mockNuxt.options, dev: true } }
      const plugin = NuxtScriptBundleTransformer({ scripts, registryConfig, ...options, nuxt }).vite() as any
      return (await runTransform(plugin, { id: 'file.js', code }))?.code
    }

    it.each([
      ['an identifier', `const opts = { id: 'G-1' }\nuseScriptGoogleAnalytics(opts)`],
      ['a member expression', `useScriptGoogleAnalytics(config.ga)`],
      ['a spread argument', `useScriptGoogleAnalytics(...args)`],
      ['an identifier with bundle: false', `const opts = { id: 'G-1', scriptOptions: { bundle: false } }\nuseScriptGoogleAnalytics(opts)`],
      ['an identifier with a bundle second argument', `useScriptGoogleAnalytics(opts, { bundle: true })`],
    ])('skips bundling for %s', async (_, code) => {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      expect(await transform(code, { scripts, registryConfig })).toBeUndefined()
      expect(warn).not.toHaveBeenCalled()
      warn.mockRestore()
    })

    it('warns once per composable in dev', async () => {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      expect(await transformDev(`useScriptGoogleAnalytics(opts)\nuseScriptGoogleAnalytics(other)`)).toBeUndefined()
      expect(warn.mock.calls).toEqual([[message]])
      warn.mockRestore()
    })

    it('does not warn in dev when the registry config turns bundling off', async () => {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      const code = await transformDev(`useScriptGoogleAnalytics(opts)`, {
        registryConfig: { googleAnalytics: { id: 'G-CONFIG', scriptOptions: { bundle: false } } },
      })
      expect(code).toBeUndefined()
      expect(warn).not.toHaveBeenCalled()
      warn.mockRestore()
    })

    it('does not warn in dev when the call turns bundling off', async () => {
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
      expect(await transformDev(`useScriptGoogleAnalytics(opts, { bundle: false })`)).toBeUndefined()
      expect(warn).not.toHaveBeenCalled()
      warn.mockRestore()
    })

    describe('with an active proxy', () => {
      const proxied = {
        scripts: [{ ...scripts[0], proxy: true }] as any as Required<RegistryScript>[],
        proxyConfiguredKeys: new Set(['googleAnalytics']),
        proxyConfigs: { googleAnalytics: { domains: ['www.googletagmanager.com'] } } as any,
        proxyPrefix: '/_scripts/p',
      }

      it('fails the build with a clear error', async () => {
        await expect(transform(`useScriptGoogleAnalytics(opts)`, { ...proxied, registryConfig }))
          .rejects
          .toThrow('`useScriptGoogleAnalytics()` options are not an inline object. The `googleAnalytics` proxy rewrites the script at build time, so it needs inline options.')
      })

      it.each([
        ['the registry config turns bundling off', `useScriptGoogleAnalytics(opts)`, { googleAnalytics: { id: 'G-CONFIG', scriptOptions: { bundle: false } } }],
        ['the call turns bundling off', `useScriptGoogleAnalytics(opts, { bundle: false })`, registryConfig],
        ['the call turns the proxy off', `useScriptGoogleAnalytics(opts, { proxy: false })`, registryConfig],
      ])('skips bundling when %s', async (_, code, config) => {
        expect(await transform(code, { ...proxied, registryConfig: config })).toBeUndefined()
      })

      it('skips calls the registry config cannot resolve', async () => {
        const unresolved = [{ ...proxied.scripts[0], bundle: { resolve: () => false } }] as any as Required<RegistryScript>[]
        expect(await transform(`useScriptGoogleAnalytics(opts)`, { ...proxied, scripts: unresolved })).toBeUndefined()
      })
    })
  })

  describe('bundle property removal', () => {
    it.each([
      ['first, before a spread', `{ bundle: true, ...opts }`, `{ ...opts }`],
      ['middle, before a spread', `{ a: 1, bundle: true, ...opts }`, `{ a: 1, ...opts }`],
      ['first, with a spread and another property after', `{ bundle: true, ...opts, a: 1 }`, `{ ...opts, a: 1 }`],
      ['middle, after a spread', `{ ...opts, bundle: true, a: 1 }`, `{ ...opts, a: 1 }`],
      ['last, after a spread', `{ ...opts, bundle: true }`, `{ ...opts }`],
      ['last, after a spread, with a trailing comma', `{ ...opts, bundle: true, }`, `{ ...opts, }`],
      ['last, with a trailing comma', `{ a: 1, bundle: true, }`, `{ a: 1, }`],
      ['first, multi-line', `{\n  bundle: true,\n  ...opts,\n}`, `{\n  ...opts,\n}`],
      ['middle, multi-line', `{\n  a: 1,\n  bundle: true,\n  b: 2,\n}`, `{\n  a: 1,\n  b: 2,\n}`],
      ['last, multi-line, with a trailing comma', `{\n  a: 1,\n  bundle: true,\n}`, `{\n  a: 1,\n}`],
    ])('removes bundle when it is %s', async (_, options, expected) => {
      const code = await transform(`const instance = useScript('https://example.com/s.js', ${options})`)
      expect(code).toBe(`const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', ${expected})`)
      // eslint-disable-next-line no-new-func
      expect(() => new Function(code!)).not.toThrow()
    })
  })

  it('static src integration is transformed - opt-in', async () => {
    const code = await transform(
      `const instance = useScriptFathomAnalytics({ site: '123' }, { bundle: true, })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://cdn.usefathom.com/script.js'
              },
            },
            import: {
              name: 'useScriptFathomAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptFathomAnalytics({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' },  site: '123' }, )"`)
  })

  it('static src integration is transformed - opt-out', async () => {
    const code = await transform(
      `const instance = useScriptFathomAnalytics({ site: '123' }, { bundle: false })`,
      {
        scripts: [
          {
            capabilities: { bundle: true },
            bundle: {
              resolve() {
                return 'https://cdn.usefathom.com/script.js'
              },
            },
            import: {
              name: 'useScriptFathomAnalytics',
              from: '',
            },
          },
        ],

      },
    )
    expect(code).toMatchInlineSnapshot(`undefined`)
  })

  it('dynamic src integration is transformed - default', async () => {
    vi.mocked(hash).mockImplementationOnce(src => (src.pathname))
    const code = await transform(
      `const instance = useScriptIntercom({ app_id: '123' })`,
      {
        scripts: [
          {
            bundle: {
              resolve(options?: IntercomInput) {
                return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
              },
            },
            import: {
              name: 'useScriptIntercom',
              from: '',
            },
          },
        ],

      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptIntercom({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' },  app_id: '123' })"`)
  })

  it('dynamic src integration can be opted-out explicit', async () => {
    const code = await transform(
      `const instance = useScriptIntercom({ app_id: '123' }, { bundle: false })`,
      {
        scripts: [
          {
            bundle: {
              resolve(options?: IntercomInput) {
                return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
              },
            },
            import: {
              name: 'useScriptIntercom',
              from: '',
            },
          },
        ],

      },
    )
    expect(code).toMatchInlineSnapshot(`undefined`)
  })

  it('dynamic src integration can be opt-in explicit', async () => {
    vi.mocked(hash).mockImplementationOnce(src => src.pathname)
    const code = await transform(
      `const instance = useScriptIntercom({ app_id: '123' }, { bundle: true })`,
      {
        scripts: [
          {
            bundle: {
              resolve(options?: IntercomInput) {
                return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
              },
            },
            import: {
              name: 'useScriptIntercom',
              from: '',
            },
          },
        ],

      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptIntercom({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' },  app_id: '123' }, )"`)
  })

  it('can re-use opt-in once it\'s loaded', async () => {
    const code = await transform(
      [`const instance = useScriptIntercom({ app_id: '123' }, { bundle: true })`, `const instance2 = useScriptIntercom()`].join('\n'),
      {
        scripts: [
          {
            bundle: {
              resolve(options?: IntercomInput) {
                return joinURL(`https://widget.intercom.io/widget`, options?.app_id || '')
              },
            },
            import: {
              name: 'useScriptIntercom',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`
      "const instance = useScriptIntercom({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' },  app_id: '123' }, )
      const instance2 = useScriptIntercom({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' } })"
    `)
  })

  it('useScriptNpm', async () => {
    vi.mocked(hash).mockImplementationOnce(src => ohash(src.pathname))
    const code = await transform(
      `const instance = useScriptNpm({ packageName: 'jsconfetti', version: '1.0.0', file: 'dist/index.js' })`,
      {
        scripts: [
          {
            bundle: {
              resolve(options?: NpmInput) {
                return withBase(options?.file || '', `https://unpkg.com/${options?.packageName || ''}@${options?.version || 'latest'}`)
              },
            },
            import: {
              name: 'useScriptNpm',
              from: '',
            },
          },
        ],

      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptNpm({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' },  packageName: 'jsconfetti', version: '1.0.0', file: 'dist/index.js' })"`)
  })

  it('useScript broken #1', async () => {
    vi.mocked(hash).mockImplementationOnce(src => ohash(src.pathname))

    const code = await transform(
      `import { defineComponent as _defineComponent } from "vue";
import { useScript } from "#imports";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "bundle-use-script",
  setup(__props, { expose: __expose }) {
    __expose();
    const { myScript, $script } = useScript("/myScript.js", {
      bundle: true,
      use() {
        return {
          // @ts-expect-error untyped
          myScript: window.myScript
        };
      }
    });
    myScript("test");
    const __returned__ = { myScript, $script };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});`,
    )
    expect(code).toMatch(/useScript\('\/_scripts\/assets\/[a-f0-9]{16}\.js', \{/)
  })

  it('uses baseURL without cdnURL', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')

    const code = await transform(
      `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
      bundle: true,
    })`,
      {
        assetsBaseURL: '/_scripts/assets',
      },
    )

    // Without cdnURL configured, it should use baseURL
    expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)
  })

  it('bundle: "force" works the same as bundle: true', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
    const code = await transform(
      `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
      bundle: 'force',
    })`,

    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)
  })

  it('registry script with scriptOptions.bundle: "force"', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'analytics')
    const code = await transform(
      `const instance = useScriptGoogleAnalytics({
        id: 'GA_MEASUREMENT_ID',
        scriptOptions: {
          bundle: 'force'
        }
      })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://www.googletagmanager.com/gtag/js'
              },
            },
            import: {
              name: 'useScriptGoogleAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`
      "const instance = useScriptGoogleAnalytics({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' }, 
              id: 'GA_MEASUREMENT_ID',
              scriptOptions: {
                bundle: 'force'
              }
            })"
    `)
  })

  it('top-level bundle: "force"', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'gtag/js')
    const code = await transform(
      `const instance = useScriptGoogleAnalytics({
        id: 'GA_MEASUREMENT_ID'
      }, {
        bundle: 'force'
      })`,
      {
        scripts: [
          {
            bundle: {
              resolve() {
                return 'https://www.googletagmanager.com/gtag/js'
              },
            },
            import: {
              name: 'useScriptGoogleAnalytics',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`
      "const instance = useScriptGoogleAnalytics({ scriptInput: { src: '/_scripts/assets/e3b0c44298fc1c14.js' }, 
              id: 'GA_MEASUREMENT_ID'
            }, )"
    `)
  })

  it('custom cache max age is passed through', async () => {
    vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
    const customCacheMaxAge = 3600000 // 1 hour

    const code = await transform(
      `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
        bundle: true,
      })`,
      {
        cacheMaxAge: customCacheMaxAge,
      },
    )

    // Verify transformation still works with custom cache duration
    expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)
  })

  describe('cache invalidation', () => {
    beforeEach(() => {
      // Reset all mocks for bundleStorage
      mockBundleStorage.getItem.mockReset()
      mockBundleStorage.setItem.mockReset()
      mockBundleStorage.getItemRaw.mockReset()
      mockBundleStorage.setItemRaw.mockReset()
      mockBundleStorage.hasItem.mockReset()
      vi.clearAllMocks()
    })

    it('should detect expired cache when metadata is missing', async () => {
      // Mock storage to not have metadata
      mockBundleStorage.getItem.mockResolvedValue(null)

      // Import the isCacheExpired function - we need to access it for testing
      const { isCacheExpired } = await import('../../packages/script/src/plugins/transform')

      const isExpired = await isCacheExpired(mockBundleStorage, 'test-file.js')
      expect(isExpired).toBe(true)
      expect(mockBundleStorage.getItem).toHaveBeenCalledWith('bundle-meta:test-file.js')
    })

    it('should detect expired cache when timestamp is missing', async () => {
      // Mock storage to have metadata without timestamp
      mockBundleStorage.getItem.mockResolvedValue({})

      const { isCacheExpired } = await import('../../packages/script/src/plugins/transform')

      const isExpired = await isCacheExpired(mockBundleStorage, 'test-file.js')
      expect(isExpired).toBe(true)
    })

    it('should detect expired cache when cache is older than maxAge', async () => {
      const now = Date.now()
      const twoDaysAgo = now - (2 * 24 * 60 * 60 * 1000)
      const oneDayInMs = 24 * 60 * 60 * 1000

      // Mock storage to have old timestamp
      mockBundleStorage.getItem.mockResolvedValue({ timestamp: twoDaysAgo })

      const { isCacheExpired } = await import('../../packages/script/src/plugins/transform')

      const isExpired = await isCacheExpired(mockBundleStorage, 'test-file.js', oneDayInMs)
      expect(isExpired).toBe(true)
    })

    it('should detect fresh cache when within maxAge', async () => {
      const now = Date.now()
      const oneHourAgo = now - (60 * 60 * 1000)
      const oneDayInMs = 24 * 60 * 60 * 1000

      // Mock storage to have recent timestamp
      mockBundleStorage.getItem.mockResolvedValue({ timestamp: oneHourAgo })

      const { isCacheExpired } = await import('../../packages/script/src/plugins/transform')

      const isExpired = await isCacheExpired(mockBundleStorage, 'test-file.js', oneDayInMs)
      expect(isExpired).toBe(false)
    })

    it('should use custom cacheMaxAge when provided', async () => {
      const now = Date.now()
      const twoHoursAgo = now - (2 * 60 * 60 * 1000)
      const oneHourInMs = 60 * 60 * 1000

      // Mock storage to have timestamp older than custom maxAge
      mockBundleStorage.getItem.mockResolvedValue({ timestamp: twoHoursAgo })

      const { isCacheExpired } = await import('../../packages/script/src/plugins/transform')

      const isExpired = await isCacheExpired(mockBundleStorage, 'test-file.js', oneHourInMs)
      expect(isExpired).toBe(true)
    })

    it('should bypass cache when forceDownload is true', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')

      // Mock that cache exists and is fresh
      mockBundleStorage.hasItem.mockResolvedValue(true)
      mockBundleStorage.getItem.mockResolvedValue({
        timestamp: Date.now(),
      })
      mockBundleStorage.getItemRaw.mockResolvedValue(Buffer.from('cached content'))

      // Mock successful fetch for force download
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
        headers: {
          get: () => null,
        },
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: 'force',
        })`,
        {
          renderedScript: new Map(),
        },
      )

      // Verify the script was fetched (not just cached)
      expect(fetch).toHaveBeenCalled()
      expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)
    })

    it('should bypass cache for registry scriptOptions.bundle force', async () => {
      // Mock that cache exists and is fresh
      mockBundleStorage.hasItem.mockResolvedValue(true)
      mockBundleStorage.getItem.mockResolvedValue({
        timestamp: Date.now(),
      })
      mockBundleStorage.getItemRaw.mockResolvedValue(Buffer.from('cached content'))

      // Mock successful fetch for force download
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
        headers: {
          get: () => null,
        },
      } as any)

      const code = await transform(
        `const instance = useScriptSnapchatPixel({
          id: '2295cbcc-cb3f-4727-8c09-1133b742722c',
          scriptOptions: {
            bundle: 'force',
            trigger: 'client'
          }
        })`,
        {
          renderedScript: new Map(),
          scripts: [
            {
              bundle: {
                resolve() {
                  return 'https://sc-static.net/scevent.min.js'
                },
              },
              import: {
                name: 'useScriptSnapchatPixel',
                from: '',
              },
            },
          ] as any,
        },
      )

      expect(fetch).toHaveBeenCalled()
      expect(code).toContain('scriptInput: { src: \'/_scripts/assets/e3b0c44298fc1c14.js\' }')
    })

    it('should store bundle metadata with timestamp on download', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')

      // Mock that cache doesn't exist
      mockBundleStorage.hasItem.mockResolvedValue(false)

      // Mock successful fetch
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
        headers: {
          get: () => null,
        },
      } as any)

      const renderedScript = new Map()

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          renderedScript,
        },
      )

      expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/e3b0c44298fc1c14.js', )"`)

      // Verify metadata was stored
      const metadataCall = mockBundleStorage.setItem.mock.calls.find(call =>
        call[0].startsWith('bundle-meta:'),
      )
      expect(metadataCall).toBeDefined()
      expect(metadataCall[1]).toMatchObject({
        timestamp: expect.any(Number),
        src: 'https://static.cloudflareinsights.com/beacon.min.js',
        filename: expect.stringContaining('beacon.min'),
      })
    })

    it('should use cached content when cache is fresh', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')

      const cachedContent = Buffer.from('cached script content')

      // Mock that cache exists and is fresh
      mockBundleStorage.hasItem.mockResolvedValue(true)
      mockBundleStorage.getItem.mockResolvedValue({
        timestamp: Date.now(),
      })
      mockBundleStorage.getItemRaw.mockResolvedValue(cachedContent)

      const renderedScript = new Map()

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          renderedScript,
          cacheMaxAge: 24 * 60 * 60 * 1000, // 1 day
        },
      )

      expect(code).toMatchInlineSnapshot(`"const instance = useScript('/_scripts/assets/951c324253eef4b3.js', )"`)

      // Verify fetch was not called (used cache)
      expect(fetch).not.toHaveBeenCalled()

      // Verify cache methods were called correctly
      expect(mockBundleStorage.hasItem).toHaveBeenCalledWith('bundle:beacon.min.js')
      expect(mockBundleStorage.getItem).toHaveBeenCalledWith('bundle-meta:beacon.min.js')
      expect(mockBundleStorage.getItemRaw).toHaveBeenCalledWith('bundle:beacon.min.js')

      // renderedScript is keyed by the content-addressed public URL, so locate the entry by source.
      const scriptEntry = [
        ...renderedScript.values(),
      ].find(e => !(e instanceof Error) && e.src === 'https://static.cloudflareinsights.com/beacon.min.js')
      expect(scriptEntry).toBeDefined()
      expect(scriptEntry?.content).toBe(cachedContent)
      expect(scriptEntry?.size).toBe(cachedContent.length / 1024)
    })
  })

  it('registry config is passed to bundle resolve functions - no function arguments', async () => {
    vi.mocked(hash).mockImplementationOnce(src => src.pathname)
    const code = await transform(
      `const instance = useScriptGoogleTagManager()`,
      {
        registryConfig: {
          googleTagManager: {
            id: 'GTM-REGISTRY-CONFIG',
          },
        },
        scripts: [
          {
            registryKey: 'googleTagManager',
            bundle: {
              resolve(options: any) {
                if (!options?.id) {
                  return false
                }
                return `https://www.googletagmanager.com/gtm.js?id=${options.id}`
              },
            },
            import: {
              name: 'useScriptGoogleTagManager',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleTagManager({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' } })"`)
  })

  it('registry config falls back to the derived key when the entry has no registryKey', async () => {
    vi.mocked(hash).mockImplementationOnce(src => src.pathname)
    let resolveOptions: any
    const code = await transform(
      `const instance = useScriptMyAnalytics({})`,
      {
        registryConfig: {
          myAnalytics: {
            id: 'X',
          },
        },
        scripts: [
          {
            // hook-style custom registry entry: import.name only, no registryKey
            bundle: {
              resolve(options: any) {
                resolveOptions = options
                if (!options?.id) {
                  return false
                }
                return `https://analytics.example.com/sdk.js?id=${options.id}`
              },
            },
            import: {
              name: 'useScriptMyAnalytics',
              from: '',
            },
          } as any,
        ],
      },
    )
    expect(resolveOptions).toMatchObject({ id: 'X' })
    // The content-addressed hash depends on shared cache-mock state, so match
    // the bundled asset URL by pattern; the behavioural assertion is above.
    expect(code).toMatch(/useScriptMyAnalytics\(\{ scriptInput: \{ src: '\/_scripts\/assets\/[a-f0-9]{16}\.js' \}, \}\)/)
  })

  describe('configuration merging', () => {
    it('supports both scripts.registry and runtimeConfig.public.scripts - runtime config takes precedence', async () => {
      vi.mocked(hash).mockImplementationOnce(src => src.pathname)
      const code = await transform(
        `const instance = useScriptGoogleTagManager()`,
        {
          // This simulates the merged config where runtimeConfig.public.scripts overrides scripts.registry
          registryConfig: {
            googleTagManager: {
              id: 'GTM-FROM-RUNTIME-CONFIG', // This should take precedence
              debug: false, // This comes from registry config
            },
          },
          scripts: [
            {
              registryKey: 'googleTagManager',
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false
                  }
                  const url = new URL('https://www.googletagmanager.com/gtm.js')
                  url.searchParams.set('id', options.id)
                  if (options.debug) {
                    url.searchParams.set('debug', '1')
                  }
                  return url.toString()
                },
              },
              import: {
                name: 'useScriptGoogleTagManager',
                from: '',
              },
            },
          ],
        },
      )
      expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleTagManager({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' } })"`)
    })

    it('merges multiple properties from registry config', async () => {
      vi.mocked(hash).mockImplementationOnce(src => src.pathname)
      const code = await transform(
        `const instance = useScriptGoogleTagManager()`,
        {
          registryConfig: {
            googleTagManager: {
              id: 'GTM-CONFIG-ID',
              debug: true,
              l: 'dataLayer',
              auth: 'auth-token',
            },
          },
          scripts: [
            {
              registryKey: 'googleTagManager',
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false
                  }
                  const url = new URL('https://www.googletagmanager.com/gtm.js')
                  url.searchParams.set('id', options.id)
                  if (options.l)
                    url.searchParams.set('l', options.l)
                  if (options.auth)
                    url.searchParams.set('gtm_auth', options.auth)
                  if (options.debug)
                    url.searchParams.set('gtm_debug', 'x')
                  return url.toString()
                },
              },
              import: {
                name: 'useScriptGoogleTagManager',
                from: '',
              },
            },
          ],
        },
      )
      expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleTagManager({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' } })"`)
    })

    it('function arguments override merged registry config', async () => {
      vi.mocked(hash).mockImplementationOnce(src => src.pathname)
      const code = await transform(
        `const instance = useScriptGoogleTagManager({ id: 'GTM-FUNCTION-OVERRIDE', customParam: 'test' })`,
        {
          registryConfig: {
            googleTagManager: {
              id: 'GTM-CONFIG-ID',
              debug: true,
              l: 'dataLayer',
            },
          },
          scripts: [
            {
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false
                  }
                  const url = new URL('https://www.googletagmanager.com/gtm.js')
                  url.searchParams.set('id', options.id)
                  if (options.l)
                    url.searchParams.set('l', options.l)
                  if (options.debug)
                    url.searchParams.set('gtm_debug', 'x')
                  if (options.customParam)
                    url.searchParams.set('custom', options.customParam)
                  return url.toString()
                },
              },
              import: {
                name: 'useScriptGoogleTagManager',
                from: '',
              },
            },
          ],
        },
      )
      // Function args take precedence: id from function, debug and l from registry
      expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleTagManager({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' },  id: 'GTM-FUNCTION-OVERRIDE', customParam: 'test' })"`)
    })

    it('works with empty registry config', async () => {
      const code = await transform(
        `const instance = useScriptGoogleTagManager()`,
        {
          registryConfig: {}, // Empty registry config
          scripts: [
            {
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false // Should return false since no id provided
                  }
                  return `https://www.googletagmanager.com/gtm.js?id=${options.id}`
                },
              },
              import: {
                name: 'useScriptGoogleTagManager',
                from: '',
              },
            },
          ],
        },
      )
      // Should not transform since bundle resolve returns false
      expect(code).toBeUndefined()
    })

    it('works with undefined registry config', async () => {
      const code = await transform(
        `const instance = useScriptGoogleTagManager()`,
        {
          registryConfig: undefined, // No registry config
          scripts: [
            {
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false // Should return false since no id provided
                  }
                  return `https://www.googletagmanager.com/gtm.js?id=${options.id}`
                },
              },
              import: {
                name: 'useScriptGoogleTagManager',
                from: '',
              },
            },
          ],
        },
      )
      // Should not transform since bundle resolve returns false
      expect(code).toBeUndefined()
    })

    it('handles nested registry config properly', async () => {
      vi.mocked(hash).mockImplementationOnce(src => src.pathname)
      const code = await transform(
        `const instance = useScriptGoogleAnalytics()`,
        {
          registryConfig: {
            googleAnalytics: {
              id: 'GA-CONFIG-ID',
              config: {
                send_page_view: false,
                custom_map: { custom_parameter_1: 'dimension1' },
              },
            },
            // Also test that other configs don't interfere
            googleTagManager: {
              id: 'GTM-OTHER-ID',
            },
          },
          scripts: [
            {
              registryKey: 'googleAnalytics',
              bundle: {
                resolve(options: any) {
                  if (!options?.id) {
                    return false
                  }
                  const url = new URL('https://www.googletagmanager.com/gtag/js')
                  url.searchParams.set('id', options.id)
                  return url.toString()
                },
              },
              import: {
                name: 'useScriptGoogleAnalytics',
                from: '',
              },
            },
          ],
        },
      )
      expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleAnalytics({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' } })"`)
    })
  })

  it('registry config merges with function arguments - function args take precedence', async () => {
    vi.mocked(hash).mockImplementationOnce(src => src.pathname)
    const code = await transform(
      `const instance = useScriptGoogleTagManager({ id: 'GTM-FUNCTION-ARG' })`,
      {
        registryConfig: {
          googleTagManager: {
            id: 'GTM-REGISTRY-CONFIG',
            debug: true,
          },
        },
        scripts: [
          {
            bundle: {
              resolve(options: any) {
                if (!options?.id) {
                  return false
                }
                const url = new URL('https://www.googletagmanager.com/gtm.js')
                url.searchParams.set('id', options.id)
                if (options.debug) {
                  url.searchParams.set('debug', '1')
                }
                return url.toString()
              },
            },
            import: {
              name: 'useScriptGoogleTagManager',
              from: '',
            },
          },
        ],
      },
    )
    expect(code).toMatchInlineSnapshot(`"const instance = useScriptGoogleTagManager({ scriptInput: { src: '/_scripts/assets/951c324253eef4b3.js' },  id: 'GTM-FUNCTION-ARG' })"`)
  })

  describe('integrity', () => {
    beforeEach(() => {
      mockBundleStorage.getItem.mockReset()
      mockBundleStorage.setItem.mockReset()
      mockBundleStorage.getItemRaw.mockReset()
      mockBundleStorage.setItemRaw.mockReset()
      mockBundleStorage.hasItem.mockReset()
      vi.clearAllMocks()
    })

    it('injects integrity attribute for useScript(string) pattern', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: true,
          renderedScript: new Map(),
        },
      )

      // Should convert to object form with integrity and crossorigin
      expect(code).toContain('integrity:')
      expect(code).toContain('sha384-')
      expect(code).toContain(`crossorigin: 'anonymous'`)
    })

    it('injects integrity attribute for useScript({ src }) pattern', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript({ src: 'https://static.cloudflareinsights.com/beacon.min.js' }, {
          bundle: true,
        })`,
        {
          integrity: true,
          renderedScript: new Map(),
        },
      )

      expect(code).toContain('integrity:')
      expect(code).toContain('sha384-')
      expect(code).toContain(`crossorigin: 'anonymous'`)
    })

    it('injects integrity for registry scripts via scriptInput', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'gtag')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("analytics")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScriptGoogleAnalytics({ id: 'GA-123' }, { bundle: true })`,
        {
          integrity: true,
          renderedScript: new Map(),
          scripts: [
            {
              bundle: {
                resolve() {
                  return 'https://www.googletagmanager.com/gtag/js'
                },
              },
              import: {
                name: 'useScriptGoogleAnalytics',
                from: '',
              },
            },
          ],
        },
      )

      expect(code).toContain('scriptInput:')
      expect(code).toContain('integrity:')
      expect(code).toContain('sha384-')
      expect(code).toContain(`crossorigin: 'anonymous'`)
    })

    it('supports sha256 algorithm', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: 'sha256',
          renderedScript: new Map(),
        },
      )

      expect(code).toContain('sha256-')
    })

    it('supports sha512 algorithm', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: 'sha512',
          renderedScript: new Map(),
        },
      )

      expect(code).toContain('sha512-')
    })

    it('does not inject integrity when disabled', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: false,
          renderedScript: new Map(),
        },
      )

      expect(code).not.toContain('integrity:')
      expect(code).not.toContain('crossorigin:')
    })

    it('computes integrity from cached content', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')

      const cachedContent = Buffer.from('cached script content')

      mockBundleStorage.hasItem.mockResolvedValue(true)
      mockBundleStorage.getItem.mockResolvedValue({
        timestamp: Date.now(),
      })
      mockBundleStorage.getItemRaw.mockResolvedValue(cachedContent)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: true,
          renderedScript: new Map(),
        },
      )

      // Integrity is computed fresh from cached content, yielding a deterministic SRI hash.
      expect(code).toMatch(/integrity: 'sha384-[A-Za-z0-9+/=]+'/)
    })

    it('uses content-addressed public filename', async () => {
      vi.mocked(hash).mockImplementationOnce(() => 'beacon.min')
      mockBundleStorage.hasItem.mockResolvedValue(false)

      const scriptContent = Buffer.from('console.log("test")')
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: () => Promise.resolve(scriptContent),
        headers: {
          get: () => null,
        },
        _data: scriptContent,
      } as any)

      const code = await transform(
        `const instance = useScript('https://static.cloudflareinsights.com/beacon.min.js', {
          bundle: true,
        })`,
        {
          integrity: true,
          renderedScript: new Map(),
        },
      )

      // Public URL should not be derived from the source URL hash ('beacon.min');
      // it must be a content hash so changed content yields a changed filename.
      expect(code).not.toContain('/_scripts/assets/beacon.min.js')
      expect(code).toMatch(/\/_scripts\/assets\/[a-f0-9]{16}\.js/)
    })
  })

  describe.todo('fallbackOnSrcOnBundleFail', () => {
    beforeEach(() => {
      vi.mocked($fetch).mockImplementationOnce(() => Promise.reject(new Error('fetch error')))
    })

    const scripts = [
      {
        label: 'NPM',
        bundle: {
          resolve() {
            return 'bundle.js'
          },
        },
        logo: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 256 256"><path fill="#C12127" d="M0 256V0h256v256z"/><path fill="#FFF" d="M48 48h160v160h-32V80h-48v128H48z"/></svg>`,
        category: 'utility',
        import: {
          name: 'useScriptNpm',
          // key is based on package name
          from: 'somewhere',
        },
      },
    ]
    it('should throw error if bundle fails and fallbackOnSrcOnBundleFail is false', async () => {
      await expect(async () => await transform(`const instance = useScriptNpm({
  packageName: 'js-confetti',
  file: 'dist/js-confetti.browser.js',
  version: '0.15.0',
  scriptOptions: {
    bundle: true
  },
})`, { fallbackOnSrcOnBundleFail: false, scripts })).rejects.toThrow(`Failed to fetch`)
    })

    it('should not throw error if bundle fails and fallbackOnSrcOnBundleFail is true', async () => {
      vi.mocked(hash).mockImplementationOnce(src => ohash(src.pathname))

      vi.mocked(fetch).mockImplementationOnce(() => Promise.reject(new Error('fetch error')))

      const code = await transform(`const instance = useScriptNpm({
  packageName: 'js-confetti',
  file: 'dist/js-confetti.browser.js',
  version: '0.12.0',
  scriptOptions: {
    trigger: useScriptTriggerElement({ trigger: 'mouseover', el: mouseOverEl }),
    use() {
      return { JSConfetti: window.JSConfetti }
    },
    bundle: true
  },
})`, { fallbackOnSrcOnBundleFail: true, scripts })
      expect(code).toMatchInlineSnapshot(`
        "const instance = useScriptNpm({ scriptInput: { src: '/_scripts/assets/U6Ua8p1giF.js' },
          packageName: 'js-confetti',
          file: 'dist/js-confetti.browser.js',
          version: '0.12.0',
          scriptOptions: {
            trigger: useScriptTriggerElement({ trigger: 'mouseover', el: mouseOverEl }),
            use() {
              return { JSConfetti: window.JSConfetti }
            },
            bundle: true
          },
        })"
      `)
      expect(code).toContain('bundle.js')
    })
  })

  describe('module scope', () => {
    const bundled = `const instance = useScript('https://example.com/s.js', { bundle: true })`

    it.each([
      'file.ts',
      'file.mts',
      'file.cts',
      'file.mjs',
      'file.jsx',
      'file.vue',
      'file.vue?vue&type=script&setup=true&lang.ts',
      'file.ts?t=1699999999999',
    ])('transforms %s', async (id) => {
      vi.mocked(hash).mockImplementationOnce(() => 's')
      expect(await transformId(id, bundled)).toContain('/_scripts/')
    })

    it.each([
      'file.vue?vue&type=style&index=0&lang.css',
      'file.vue?nuxt_component=async',
    ])('leaves %s alone', async (id) => {
      expect(await transformId(id, bundled)).toBeUndefined()
    })
  })
})
