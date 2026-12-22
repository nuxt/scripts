import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { findPackageJson, findPackageJsonFallback } from '../../packages/script/src/package-json'

function writePackage(root: string, name: string, manifest: Record<string, unknown>, files: Record<string, string> = {}) {
  const packageDir = join(root, 'node_modules', ...name.split('/'))
  mkdirSync(packageDir, { recursive: true })
  const packageJsonPath = join(packageDir, 'package.json')
  writeFileSync(packageJsonPath, JSON.stringify({ name, version: '1.0.0', ...manifest }))
  for (const [file, contents] of Object.entries(files))
    writeFileSync(join(packageDir, file), contents)
  return packageJsonPath
}

describe('findPackageJson', () => {
  let root: string
  let appBase: URL
  let modulesBase: URL
  let regularManifest: string
  let scopedManifest: string
  let esmOnlyManifest: string

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'nuxt-scripts-package-json-'))
    mkdirSync(join(root, 'app'), { recursive: true })
    writeFileSync(join(root, 'app', 'index.mjs'), '')
    appBase = pathToFileURL(join(root, 'app', 'index.mjs'))
    modulesBase = pathToFileURL(`${join(root, 'node_modules')}/`)

    regularManifest = writePackage(root, 'regular-pkg', {
      main: 'index.js',
    }, {
      'index.js': 'module.exports = {}',
    })
    scopedManifest = writePackage(root, '@scope/scoped-pkg', {
      exports: { '.': './index.js' },
    }, {
      'index.js': 'module.exports = {}',
    })
    esmOnlyManifest = writePackage(root, 'esm-only-pkg', {
      type: 'module',
      exports: { '.': { import: './index.mjs' } },
    }, {
      'index.mjs': 'export default {}',
    })
  })

  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('uses the native findPackageJSON implementation when available', () => {
    expect(typeof (process.versions as { bun?: string }).bun).toBe('undefined')
    expect(findPackageJson('regular-pkg', appBase)).toBe(regularManifest)
  })

  it('resolves a package with its package.json exported', () => {
    expect(findPackageJsonFallback('regular-pkg', appBase)).toBe(regularManifest)
  })

  it('resolves scoped packages whose exports omit package.json', () => {
    expect(findPackageJsonFallback('@scope/scoped-pkg', appBase)).toBe(scopedManifest)
  })

  it('resolves ESM-only packages without a require condition', () => {
    expect(findPackageJsonFallback('esm-only-pkg', appBase)).toBe(esmOnlyManifest)
  })

  it('resolves packages from a node_modules directory URL', () => {
    expect(findPackageJsonFallback('regular-pkg', modulesBase)).toBe(regularManifest)
  })

  it('returns undefined for missing packages', () => {
    expect(findPackageJsonFallback('missing-pkg', appBase)).toBeUndefined()
    expect(findPackageJson('missing-pkg', appBase)).toBeUndefined()
  })
})
