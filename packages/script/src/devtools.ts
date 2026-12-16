import type { ModuleCustomTab } from '@nuxt/devtools-kit/types'
import type { Nuxt } from '@nuxt/schema'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ProxyConfig, RegistryScript } from './runtime/types'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createResolver, extendViteConfig, getAddDependencyCommand, resolvePath } from '@nuxt/kit'

const DEVTOOLS_UI_ROUTE = '/__nuxt-scripts'
const DEVTOOLS_UI_LOCAL_PORT = 3030
const DEVTOOLS_API_STATE_ROUTE = '/__nuxt-scripts-api/state'
const DEVTOOLS_API_MAX_BODY_SIZE = 2 * 1024 * 1024

export interface DevtoolsOptions {
  standalone?: boolean
}

// Nuxt 4 accepts `devtools: false`; Nuxt 5 types the option as an object only.
function isDevtoolsDisabled(devtools: boolean | { enabled?: boolean } | undefined) {
  return devtools === false || (typeof devtools === 'object' && devtools.enabled === false)
}

export async function setupDevtools(nuxt: Nuxt, version: string, options: DevtoolsOptions = {}) {
  if (!options.standalone && isDevtoolsDisabled(nuxt.options.devtools))
    return
  const { resolve } = createResolver(import.meta.url)
  const localClientPath = resolve('../../devtools-app/client')
  const installedManifestPath = await resolvePath('@nuxt/scripts-devtools/package.json', {
    cwd: nuxt.options.rootDir,
  })
  const installedVersion = existsSync(installedManifestPath)
    ? (JSON.parse(readFileSync(installedManifestPath, 'utf8')) as { version: string }).version
    : undefined
  const installedClientPath = installedVersion === version
    ? join(dirname(installedManifestPath), 'client')
    : ''
  const clientPath = existsSync(localClientPath) ? localClientPath : installedClientPath
  const isProductionBuild = existsSync(clientPath)

  if (isProductionBuild) {
    nuxt.hook('vite:serverCreated', async (server) => {
      const sirv = await import('sirv').then(r => r.default || r)
      server.middlewares.use(DEVTOOLS_UI_ROUTE, sirv(clientPath, { dev: true, single: true }))
    })
  }
  else if (existsSync(resolve('../../devtools-app/nuxt.config.ts'))) {
    extendViteConfig((config) => {
      config.server = config.server || {}
      config.server.proxy = config.server.proxy || {}
      config.server.proxy[DEVTOOLS_UI_ROUTE] = {
        target: `http://localhost:${DEVTOOLS_UI_LOCAL_PORT}${DEVTOOLS_UI_ROUTE}`,
        changeOrigin: true,
        followRedirects: true,
        rewrite: path => path.replace(DEVTOOLS_UI_ROUTE, ''),
      }
    })
  }

  // Standalone devtools API: in-memory state bridge between the Nuxt app client and the devtools standalone UI
  if (options.standalone) {
    setupStandaloneApi(nuxt)
  }

  const installCommand = await getAddDependencyCommand(`@nuxt/scripts-devtools@${version}`, nuxt.options.rootDir, { dev: true })
  nuxt.hook('devtools:customTabs', (tabs: ModuleCustomTab[]) => tabs.push({
    name: 'nuxt-scripts',
    title: 'Scripts',
    icon: 'carbon:script',
    view: isProductionBuild || existsSync(resolve('../../devtools-app/nuxt.config.ts'))
      ? {
          type: 'iframe',
          src: DEVTOOLS_UI_ROUTE,
        }
      : {
          type: 'launch',
          description: installedVersion && installedVersion !== version
            ? `DevTools version ${installedVersion} does not match Nuxt Scripts ${version}. Run ${installCommand}, then restart Nuxt.`
            : `Install the optional DevTools package, then restart Nuxt: ${installCommand}`,
          actions: [],
        },
  }))
}

function isLocalOrigin(origin: string) {
  try {
    const { hostname } = new URL(origin)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost')
  }
  catch {
    return false
  }
}

export function setupStandaloneApi(nuxt: Nuxt) {
  // In-memory store for serialized script state
  let scriptsState: { scripts: Record<string, any>, version?: string, firstPartyData?: any, updatedAt: number } = {
    scripts: {},
    updatedAt: 0,
  }

  nuxt.hook('vite:serverCreated', (server) => {
    server.middlewares.use(DEVTOOLS_API_STATE_ROUTE, (req: IncomingMessage, res: ServerResponse) => {
      // The standalone devtools UI runs on another local port. Other origins get no CORS headers.
      const origin = req.headers.origin
      if (origin && isLocalOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin)
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        res.setHeader('Vary', 'Origin')
      }

      if (req.method === 'OPTIONS') {
        res.statusCode = 204
        res.end()
        return
      }

      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(scriptsState))
        return
      }

      if (req.method === 'POST') {
        // A JSON content type forces a CORS preflight, so a cross-site form or text/plain request cannot write.
        const contentType = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
        if (contentType !== 'application/json') {
          req.once('error', () => {})
          req.resume()
          res.statusCode = 415
          res.end('unsupported media type')
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        let finished = false

        function cleanup() {
          req.off('data', onData)
          req.off('end', onEnd)
          req.off('aborted', onAborted)
          req.off('error', onAborted)
        }
        function onAborted() {
          finished = true
          chunks.length = 0
          cleanup()
        }
        function onData(chunk: Buffer) {
          if (finished)
            return
          size += chunk.byteLength
          if (size > DEVTOOLS_API_MAX_BODY_SIZE) {
            finished = true
            chunks.length = 0
            cleanup()
            // Drain the remainder so the keep-alive connection can be reused.
            // `cleanup()` removed the normal error handler, so keep one listener
            // attached while the unread request bytes are being discarded.
            req.once('error', () => {})
            req.resume()
            res.statusCode = 413
            res.end('payload too large')
            return
          }
          chunks.push(chunk)
        }
        function onEnd() {
          if (finished)
            return
          finished = true
          cleanup()
          try {
            // Decode once so a multi-byte UTF-8 sequence split across chunks
            // is not replaced with invalid characters before JSON parsing.
            const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            scriptsState = { ...data, updatedAt: Date.now() }
            res.statusCode = 200
            res.end('ok')
          }
          catch {
            res.statusCode = 400
            res.end('invalid json')
          }
          chunks.length = 0
        }

        req.on('data', onData)
        req.on('end', onEnd)
        req.on('aborted', onAborted)
        req.on('error', onAborted)
        return
      }

      res.statusCode = 405
      res.end('method not allowed')
    })
  })
}

// -- Proxy devtools data --

export interface ProxyDevtoolsScript {
  registryKey: string
  label: string
  logo: string
  category: string
  configKey: string
  mechanism: 'bundle-rewrite-intercept' | 'config-injection-proxy'
  hasAutoInject: boolean
  autoInjectField?: string
  hasPostProcess: boolean
  privacy: { ip: boolean, userAgent: boolean, language: boolean, screen: boolean, timezone: boolean, hardware: boolean }
  privacyLevel: 'full' | 'partial' | 'none'
  domains: string[]
}

export interface ProxyDevtoolsData {
  enabled: boolean
  proxyPrefix: string
  privacyMode: string
  scripts: ProxyDevtoolsScript[]
  totalDomains: number
  /** Path alias → real domain, so devtools can attribute aliased proxy requests. */
  aliasToDomain?: Record<string, string>
}

function computeDevtoolsPrivacyLevel(privacy: Record<string, boolean>): 'full' | 'partial' | 'none' {
  const flags = Object.values(privacy)
  if (flags.every(Boolean))
    return 'full'
  if (flags.some(Boolean))
    return 'partial'
  return 'none'
}

export function buildDevtoolsEntry(
  key: string,
  script: RegistryScript,
  configKey: string,
  proxyConfig: ProxyConfig,
): ProxyDevtoolsScript {
  const privacy = proxyConfig.privacy as Record<string, boolean>
  const normalizedPrivacy = {
    ip: !!privacy.ip,
    userAgent: !!privacy.userAgent,
    language: !!privacy.language,
    screen: !!privacy.screen,
    timezone: !!privacy.timezone,
    hardware: !!privacy.hardware,
  }
  const logo = script.logo
  const logoStr = typeof logo === 'object' ? (logo.dark || logo.light) : (logo || '')

  return {
    registryKey: key,
    label: script.label || key,
    logo: logoStr,
    category: script.category || 'unknown',
    configKey,
    mechanism: script.src === false ? 'config-injection-proxy' : 'bundle-rewrite-intercept',
    hasAutoInject: !!proxyConfig.autoInject,
    autoInjectField: proxyConfig.autoInject?.configField,
    hasPostProcess: !!(proxyConfig.sdkPatches?.length),
    privacy: normalizedPrivacy,
    privacyLevel: computeDevtoolsPrivacyLevel(normalizedPrivacy),
    domains: [...proxyConfig.domains],
  }
}

export function buildDevtoolsData(
  proxyPrefix: string,
  privacyLabel: string,
  scripts: ProxyDevtoolsScript[],
  aliasToDomain?: Record<string, string>,
): ProxyDevtoolsData {
  const allDomains = new Set<string>()
  for (const s of scripts) {
    for (const d of s.domains)
      allDomains.add(d)
  }
  return {
    enabled: true,
    proxyPrefix,
    privacyMode: privacyLabel,
    scripts,
    totalDomains: allDomains.size,
    aliasToDomain,
  }
}
