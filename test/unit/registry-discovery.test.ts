import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { discoverScripts } from '../../scripts/registry-discovery'

function fixture(slug: string, runtime?: string) {
  const root = mkdtempSync(join(tmpdir(), 'registry-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, slug)
  mkdirSync(dir)
  writeFileSync(join(dir, 'script.ts'), 'export default { label: "Example", category: "content" } satisfies ScriptDefinition')
  if (runtime)
    writeFileSync(join(dir, 'index.ts'), runtime)
  return root
}

it('discovers the public exports without executing the composable module', () => {
  const root = fixture('example-sdk', `
    throw new Error('browser only')
    function useScriptPrivate() {}
    export type ClientInput = { id: string }
    export function useScriptExampleSDK() {}
  `)
  expect(discoverScripts(root)).toEqual([{
    key: 'exampleSdk',
    slug: 'example-sdk',
    input: 'ClientInput',
    composable: 'useScriptExampleSDK',
  }])
})

it('supports a component with no runtime input', () => {
  const [entry] = discoverScripts(fixture('embed'))
  expect(entry).toMatchObject({ key: 'embed', input: null, composable: false })
})

it('rejects ambiguous public composables', () => {
  const root = fixture('ambiguous', `
    export type DemoInput = {}
    export function useScriptA() {}
    export function useScriptB() {}
  `)
  expect(() => discoverScripts(root)).toThrow(/ambiguous.*useScriptA.*useScriptB/)
})

it('reports a missing declaration before publishing an incomplete registry', () => {
  const root = fixture('demo')
  rmSync(join(root, 'demo/script.ts'))
  expect(() => discoverScripts(root)).toThrow(/demo.*script\.ts/)
})
