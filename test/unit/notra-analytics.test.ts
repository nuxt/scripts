/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { NOTRA_PINNED_BUILDS, useScriptNotraAnalytics } from '../../packages/script/src/runtime/registry/notra-analytics'

const mocks = vi.hoisted(() => ({
  definition: undefined as any,
  useRegistryScript: vi.fn(),
}))

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

vi.mock('../../packages/script/src/runtime/utils', () => ({
  useRegistryScript: mocks.useRegistryScript,
}))

function setup(options: Record<string, unknown> = { webKey: 'nwk.test' }) {
  mocks.useRegistryScript.mockImplementation((_key: string, factory: (o: any, ctx: any) => any) => {
    mocks.definition = factory(options, { scriptInput: options.scriptInput })
    return { status: ref('awaitingLoad'), signal: new AbortController().signal, load: vi.fn() }
  })
  useScriptNotraAnalytics(options as any)
  return mocks.definition.scriptInput as Record<string, unknown>
}

describe('notra analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the pinned build with its integrity hash', () => {
    const scriptInput = setup()
    expect(scriptInput.src).toBe(`https://static.usenotra.com/${NOTRA_PINNED_BUILDS.standard.file}`)
    expect(scriptInput.integrity).toBe(NOTRA_PINNED_BUILDS.standard.integrity)
    expect(scriptInput.crossorigin).toBe('anonymous')
    expect(scriptInput['data-key']).toBe('nwk.test')
  })

  it('always sets the beacon endpoint, since the script host does not accept beacons', () => {
    expect(setup()['data-api']).toBe('https://ingest.usenotra.com/api/collect')
    expect(setup({ webKey: 'nwk.test', apiUrl: 'https://example.com/collect' })['data-api']).toBe('https://example.com/collect')
  })

  it('loads the pinned plus build when errors is on', () => {
    const scriptInput = setup({ webKey: 'nwk.test', errors: true })
    expect(scriptInput.src).toBe(`https://static.usenotra.com/${NOTRA_PINNED_BUILDS.plus.file}`)
    expect(scriptInput.integrity).toBe(NOTRA_PINNED_BUILDS.plus.integrity)
  })

  it('leaves data-hash off unless hash is on, because the tracker checks only that it exists', () => {
    expect(setup()['data-hash']).toBeUndefined()
    expect(setup({ webKey: 'nwk.test', hash: false })['data-hash']).toBeUndefined()
    expect(setup({ webKey: 'nwk.test', hash: true })['data-hash']).toBe(true)
  })

  it('drops integrity for a custom script URL', () => {
    const scriptInput = setup({ webKey: 'nwk.test', scriptUrl: 'https://static.usenotra.com/notra.js' })
    expect(scriptInput.src).toBe('https://static.usenotra.com/notra.js')
    expect(scriptInput.integrity).toBeUndefined()
    expect(scriptInput.crossorigin).toBeUndefined()
  })

  it('drops integrity when scriptInput.src overrides the source', () => {
    const scriptInput = setup({ webKey: 'nwk.test', scriptInput: { src: `https://static.usenotra.com/${NOTRA_PINNED_BUILDS.plus.file}` } })
    expect(scriptInput.integrity).toBeUndefined()
    expect(scriptInput.crossorigin).toBeUndefined()
  })
})
