import type { Nuxt } from '@nuxt/schema'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getServerNitroVersion, setupNitroRuntimeCompatibility } from '../../packages/script/src/nitro-compatibility'

const kit = vi.hoisted(() => ({
  addServerTemplate: vi.fn(),
  addTypeTemplate: vi.fn(() => ({ dst: '/build/types/nuxt-scripts-nitro.d.ts' })),
  getNitroVersion: vi.fn<() => number | undefined>(),
}))

vi.mock('../../packages/script/node_modules/@nuxt/kit', () => kit)

function createNuxt(builder?: unknown): Nuxt {
  return {
    hook: vi.fn(),
    options: {
      server: { builder },
    },
  } as unknown as Nuxt
}

describe('getServerNitroVersion', () => {
  beforeEach(() => {
    kit.getNitroVersion.mockReset()
  })

  it.each([
    ['@nuxt/nitro-server', 2],
    ['@nuxt/nitro-server', 3],
    ['@nuxt/nitro-v3-server', 3],
    ['@nuxt/nitropack-server', 2],
    ['/project/node_modules/@nuxt/nitro-server/dist/index.mjs', 3],
    [undefined, 2],
  ])('returns the Nitro version for %s on Nitro %i', (builder, version) => {
    kit.getNitroVersion.mockReturnValue(version)
    expect(getServerNitroVersion(createNuxt(builder))).toBe(version)
  })

  it.each([
    ['@nuxt/vite-server'],
    ['./my-server-builder'],
    [
      {
        bundle: () => {},
      },
    ],
  ])('returns undefined for %o, whatever Nitro version is installed', (builder) => {
    kit.getNitroVersion.mockReturnValue(2)
    expect(getServerNitroVersion(createNuxt(builder))).toBeUndefined()
  })

  it('returns undefined when no Nitro version is detected', () => {
    kit.getNitroVersion.mockReturnValue(undefined)
    expect(getServerNitroVersion(createNuxt('@nuxt/nitro-server'))).toBeUndefined()
  })
})

describe('setupNitroRuntimeCompatibility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    kit.getNitroVersion.mockReset()
  })

  it('registers nothing without Nitro', () => {
    kit.getNitroVersion.mockReturnValue(undefined)
    const nuxt = createNuxt('@nuxt/vite-server')

    expect(setupNitroRuntimeCompatibility(nuxt)).toBeUndefined()
    expect(kit.addServerTemplate).not.toHaveBeenCalled()
    expect(kit.addTypeTemplate).not.toHaveBeenCalled()
    expect(nuxt.hook).not.toHaveBeenCalled()
  })

  it.each([
    [2, 'export { useNitroApp, defineCachedFunction } from \'nitropack/runtime\'\n'],
    [3, 'export { useNitroApp } from \'nitro/app\'\nexport { defineCachedFunction } from \'nitro/cache\'\n'],
  ])('registers the Nitro %i runtime helpers', (version, runtime) => {
    kit.getNitroVersion.mockReturnValue(version)
    const nuxt = createNuxt('@nuxt/nitro-server')

    expect(setupNitroRuntimeCompatibility(nuxt)).toBe(version)
    expect(kit.addServerTemplate).toHaveBeenCalledWith(expect.objectContaining({ filename: '#nuxt-scripts/nitro' }))
    expect(kit.addServerTemplate.mock.calls[0]![0].getContents()).toBe(runtime)
    expect(kit.addTypeTemplate).toHaveBeenCalledWith(expect.objectContaining({ filename: 'types/nuxt-scripts-nitro.d.ts' }), { nitro: true, node: true, nuxt: true })
    expect(nuxt.hook).toHaveBeenCalledWith('prepare:types', expect.any(Function))
  })
})
