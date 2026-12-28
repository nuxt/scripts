import { existsSync, readFileSync } from 'node:fs'
import nodeModule from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

type NodeModuleWithFindPackageJSON = typeof nodeModule & {
  findPackageJSON?: (specifier: string, base?: string | URL) => string | undefined
}

function packageNameFromSpecifier(specifier: string): string {
  if (specifier.startsWith('@')) {
    const [scope, name] = specifier.split('/')
    return scope && name ? `${scope}/${name}` : specifier
  }
  return specifier.split('/')[0] ?? specifier
}

function toBaseUrl(base: string | URL): URL {
  if (base instanceof URL)
    return base
  return base.startsWith('file:') ? new URL(base) : pathToFileURL(base)
}

function baseDirectory(base: string | URL): string {
  const url = toBaseUrl(base)
  const path = fileURLToPath(url)
  if (url.pathname.endsWith('/'))
    return path.replace(/[\\/]+$/, '') || path
  return dirname(path)
}

function findPackageJsonUpwards(startDir: string, packageName: string): string | undefined {
  let dir = startDir
  while (true) {
    const packageJsonPath = join(dir, 'package.json')
    if (existsSync(packageJsonPath)) {
      try {
        const contents = readFileSync(packageJsonPath, 'utf8')
        if ((JSON.parse(contents) as { name?: unknown }).name === packageName)
          return packageJsonPath
      }
      catch {
        // Ignore malformed or unreadable package.json files while walking upwards.
      }
    }
    const parent = dirname(dir)
    if (parent === dir)
      return
    dir = parent
  }
}

function findPackageJsonInNodeModules(startDir: string, packageName: string): string | undefined {
  let dir = startDir
  while (true) {
    const candidate = basename(dir) === 'node_modules'
      ? join(dir, ...packageName.split('/'), 'package.json')
      : join(dir, 'node_modules', ...packageName.split('/'), 'package.json')
    if (existsSync(candidate))
      return candidate
    const parent = dirname(dir)
    if (parent === dir)
      return
    dir = parent
  }
}

export function findPackageJsonFallback(specifier: string, base: string | URL): string | undefined {
  const packageName = packageNameFromSpecifier(specifier)
  const require = nodeModule.createRequire(toBaseUrl(base))
  try {
    return require.resolve(`${packageName}/package.json`)
  }
  catch {
    // Packages with an `exports` map may not expose `./package.json`; resolve an entry point instead.
  }
  try {
    const resolvedEntry = require.resolve(packageName)
    const fromEntry = findPackageJsonUpwards(dirname(resolvedEntry), packageName)
    if (fromEntry)
      return fromEntry
  }
  catch {
    // ESM-only packages without a require condition require walking node_modules directories.
  }
  return findPackageJsonInNodeModules(baseDirectory(base), packageName)
}

export function findPackageJson(specifier: string, base: string | URL): string | undefined {
  const findPackageJSON = (nodeModule as NodeModuleWithFindPackageJSON).findPackageJSON
  if (typeof findPackageJSON === 'function') {
    try {
      return findPackageJSON(specifier, base)
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ERR_MODULE_NOT_FOUND')
        return undefined
      throw error
    }
  }
  return findPackageJsonFallback(specifier, base)
}
