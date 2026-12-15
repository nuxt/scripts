import type { RequestEvent } from 'nuxt/server'
import type { ProxyPrivacyInput, ResolvedProxyPrivacy } from './utils/privacy'
import { createError, defineEventHandler, getQuery, getRequestHeaders, getRequestIP, setResponseStatus, useRuntimeConfig, useServerHooks } from 'nuxt/server'
import { matchDomain } from './utils/match-domain'
import { closePublicNetworkDispatcher, createPublicNetworkDispatcher, isPrivateNetworkResolutionError, isPublicNetworkHostname } from './utils/network-host'
import {
  anonymizeIP,
  FINGERPRINT_HEADERS,
  mergePrivacy,
  normalizeLanguage,
  normalizeUserAgent,
  resolvePrivacy,
  stripPayloadFingerprinting,
} from './utils/privacy'

interface ProxyConfig {
  /** Proxy path prefix (e.g. /_scripts/p) */
  proxyPrefix: string
  /** Allowed domains with their privacy config */
  domainPrivacy: Record<string, ProxyPrivacyInput>
  /** Configured Plausible origins that use Cloudflare's visitor IP header. */
  plausibleDomains?: string[]
  /** Reverse map of path alias → real third-party domain (when alias paths are enabled) */
  aliasToDomain?: Record<string, string>
  /** Global user override — undefined means use per-script defaults */
  privacy?: ProxyPrivacyInput
  /** Enable verbose logging (default: only in dev) */
  debug?: boolean
}

const COMPRESSION_RE = /gzip|deflate|br|compress|base64/i
const CLIENT_HINT_VERSION_RE = /;v="(\d+)\.[^"]*"/g
/** GA4 collection hosts used by gtag.js, including the www.google.com copy of /g/collect. */
const GA_COLLECT_HOST_RE = /(?:^|\.)analytics\.google\.com$|\.google-analytics\.com$|^www\.google\.com$/
const GA_COLLECT_PATH_RE = /\/g\/(?:s\/)?collect$/
const MAX_TRANSFORM_BODY_SIZE = 2 * 1024 * 1024
const UPSTREAM_TIMEOUT_MS = 15000
const MAX_UPSTREAM_REDIRECTS = 5
/** Redirect statuses a fetch follows. Other 3xx responses reach the client unchanged. */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
/** Fetch request-body-header names, removed when a redirect drops the body. */
const REQUEST_BODY_HEADERS = ['content-encoding', 'content-type']
const CACHE_AND_RANGE_REQUEST_HEADERS = new Set([
  'if-modified-since',
  'if-none-match',
  'if-range',
  'range',
])
const PREFLIGHT_REQUEST_HEADERS = new Set(['access-control-request-headers', 'access-control-request-method'])
/** Content codings every network dispatcher decodes. */
const DECODABLE_CONTENT_CODINGS = new Set([
  'br',
  'deflate',
  'gzip',
  'identity',
  'x-gzip',
])
const ZERO_QUALITY_RE = /^q=0(?:\.0{0,3})?$/

/**
 * Keep only the Accept-Encoding entries the proxy can decode. A rejecting wildcard
 * (`*;q=0`) stays, so an identity-only request for a byte range stays uncompressed.
 * With nothing left, the network dispatcher negotiates its own encodings.
 */
function toDecodableAcceptEncoding(value: string): string | undefined {
  const entries = value.split(',').map(entry => entry.trim()).filter((entry) => {
    const [coding = '', ...params] = entry.split(';').map(part => part.trim().toLowerCase())
    if (coding === '*')
      return params.some(param => ZERO_QUALITY_RE.test(param))
    return DECODABLE_CONTENT_CODINGS.has(coding)
  })
  return entries.length
    ? entries.join(', ')
    : undefined
}

const SKIP_RESPONSE_HEADERS = new Set([
  'alt-svc',
  'clear-site-data',
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'nel',
  'proxy-authenticate',
  'proxy-authorization',
  'report-to',
  'reporting-endpoints',
  'set-cookie',
  'set-cookie2',
  'strict-transport-security',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'www-authenticate',
])
// Allow only headers used for assets, collection requests, and privacy settings.
const FORWARDED_REQUEST_HEADERS = new Set([
  ...REQUEST_BODY_HEADERS,
  ...FINGERPRINT_HEADERS,
  'accept',
  'cache-control',
  'dnt',
  'origin',
  'pragma',
  'referer',
  'sec-ch-ua-arch',
  'sec-ch-ua-bitness',
  'sec-ch-ua-model',
  'sec-ch-ua-platform-version',
  'sec-fetch-dest',
  'sec-fetch-mode',
  'sec-fetch-site',
  'sec-fetch-user',
  'sec-gpc',
])

/** Load balancers can include a client port in their forwarded address. */
function stripClientAddressPort(address: string): string {
  const bracketed = address.match(/^\[([^\]]+)\](?::\d+)?$/)
  return bracketed?.[1] ?? address.replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, '$1')
}

/**
 * Read the raw request body bytes, bounded by MAX_TRANSFORM_BODY_SIZE.
 * Buffering lets privacy transforms and redirect hops replay the same bytes.
 */
async function readBodyBytes(event: RequestEvent): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const contentLength = Number(getRequestHeaders(event)['content-length'] || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_TRANSFORM_BODY_SIZE) {
    throw createError({ status: 413, statusText: 'Proxy request body too large' })
  }

  const stream = event.req.body
  if (!stream)
    return undefined
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done)
        break
      if (!value)
        continue
      total += value.byteLength
      if (total > MAX_TRANSFORM_BODY_SIZE) {
        try {
          await reader.cancel('Proxy request body too large')
        }
        catch {
          // The size-limit response takes precedence over cancellation errors.
        }
        throw createError({ status: 413, statusText: 'Proxy request body too large' })
      }
      chunks.push(value)
    }
  }
  finally {
    reader.releaseLock()
  }

  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body
}

export function withResponseBodyIdleTimeout(
  body: ReadableStream<Uint8Array>,
  timeoutMs: number,
  onTimeout: () => void,
): ReadableStream<Uint8Array> {
  const reader = body.getReader()
  let stopped = false
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  const clearIdleTimeout = () => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
      timeoutId = undefined
    }
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      timeoutId = setTimeout(() => {
        stopped = true
        const error = createError({
          status: 504,
          statusText: 'Gateway Timeout',
          message: 'Upstream response body timed out',
        })
        onTimeout()
        controller.error(error)
        void reader.cancel(error).catch((cancelError) => {
          Object.assign(error, { cause: cancelError })
        })
      }, timeoutMs)

      const result = await reader.read().catch((error) => {
        clearIdleTimeout()
        if (!stopped)
          controller.error(error)
        return undefined
      })
      clearIdleTimeout()
      if (!result || stopped)
        return
      if (result.done) {
        stopped = true
        controller.close()
        return
      }
      controller.enqueue(result.value)
    },
    async cancel(reason) {
      stopped = true
      clearIdleTimeout()
      await reader.cancel(reason)
    },
  })
}

/**
 * Strip fingerprinting from URL query string.
 * Returns both the query string and the stripped record (to avoid re-computing for hooks).
 */
function stripQueryFingerprinting(
  query: Record<string, unknown>,
  privacy: ResolvedProxyPrivacy,
): { queryString: string, stripped: Record<string, unknown> } {
  const stripped = stripPayloadFingerprinting(query, privacy)
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(stripped)) {
    const values = Array.isArray(value)
      ? value
      : [value]
    for (const item of values) {
      if (item !== undefined && item !== null) {
        params.append(key, typeof item === 'object'
          ? JSON.stringify(item)
          : String(item))
      }
    }
  }
  return {
    queryString: params.toString(),
    stripped,
  }
}

/**
 * Privacy-aware proxy handler for first-party script collection endpoints.
 * Routes requests to third-party analytics while protecting user privacy.
 */

function isUpstreamRedirect(status: number): boolean {
  return REDIRECT_STATUSES.has(status)
}

/** Map a transport failure to the gateway error the client should see. */
function upstreamFetchError(err: unknown, timedOut: boolean) {
  const blockedPrivateNetwork = isPrivateNetworkResolutionError(err)
  return createError({
    status: blockedPrivateNetwork
      ? 403
      : timedOut ? 504 : 502,
    statusText: blockedPrivateNetwork
      ? 'Local network targets are not allowed'
      : timedOut ? 'Gateway Timeout' : 'Bad Gateway',
    message: 'Proxy upstream request failed',
    cause: err,
    data: {
      errorName: (err as Error)?.name,
      errorCode: timedOut ? 'TIMEOUT' : (err as { code?: string })?.code,
    },
  })
}

interface ProxyRedirectState {
  url: URL
  method: string
  body: BodyInit | undefined
  headers: Record<string, string>
}

/**
 * Resolve an upstream redirect into the next request state, mirroring the
 * fetch spec: 301/302 replay a POST as a GET without a body, 303 replays
 * every non-idempotent method as a GET, 307/308 preserve method and body.
 * The hop is only returned after it passes the initial target's checks.
 */
function resolveProxyRedirect(
  response: Pick<Response, 'status' | 'headers'>,
  state: ProxyRedirectState,
  redirectCount: number,
  urlAllowed: (url: URL) => boolean,
): ProxyRedirectState {
  const location = response.headers.get('location')
  if (!location) {
    throw createError({
      status: 502,
      statusText: 'Invalid upstream redirect',
      message: 'Upstream redirect has no Location header',
    })
  }
  if (redirectCount >= MAX_UPSTREAM_REDIRECTS) {
    throw createError({
      status: 502,
      statusText: 'Too many upstream redirects',
      message: 'Upstream redirect limit exceeded',
    })
  }

  let nextUrl: URL
  try {
    nextUrl = new URL(location, state.url)
  }
  catch (cause) {
    throw createError({
      status: 502,
      statusText: 'Invalid upstream redirect',
      message: 'Upstream redirect URL is invalid',
      cause,
    })
  }
  if (!urlAllowed(nextUrl)) {
    throw createError({
      status: 502,
      statusText: 'Unsafe upstream redirect',
      message: `Upstream redirect target is not allowed: ${nextUrl.origin}`,
    })
  }

  const switchToGet = (response.status === 303 && state.method !== 'GET' && state.method !== 'HEAD')
    || ((response.status === 301 || response.status === 302) && state.method === 'POST')
  if (!switchToGet)
    return { ...state, url: nextUrl }

  const headers = { ...state.headers }
  for (const header of [
    ...REQUEST_BODY_HEADERS,
    ...PREFLIGHT_REQUEST_HEADERS,
  ])
    delete headers[header]
  return {
    url: nextUrl,
    method: 'GET',
    body: undefined,
    headers,
  }
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const proxyConfig = config['nuxt-scripts-proxy'] as unknown as ProxyConfig | undefined

  if (!proxyConfig) {
    throw createError({
      status: 500,
      statusText: 'First-party proxy not configured',
    })
  }

  const { proxyPrefix, domainPrivacy, aliasToDomain, privacy: globalPrivacy, debug = import.meta.dev } = proxyConfig
  const path = event.url.pathname + event.url.search
  const log = debug
    ? (message: string, ...args: any[]) => {
        // eslint-disable-next-line no-console
        console.debug(message, ...args)
      }
    : () => {}

  const queryIndex = path.indexOf('?')
  const afterPrefix = path.slice(proxyPrefix.length + 1, queryIndex === -1
    ? undefined
    : queryIndex)
  const slashIdx = afterPrefix.indexOf('/')
  const segment = slashIdx > 0
    ? afterPrefix.slice(0, slashIdx)
    : afterPrefix
  const remainingPath = slashIdx > 0
    ? afterPrefix.slice(slashIdx)
    : '/'

  // Resolve path alias back to the real third-party domain. Falls back to the
  // segment itself so verbatim-hostname paths keep working when aliasing is off.
  // `Object.hasOwn` guard: a crafted segment like `toString`/`constructor` must not
  // resolve to an inherited prototype member (which would break allowlist matching).
  const requestedDomain = aliasToDomain && Object.hasOwn(aliasToDomain, segment)
    ? aliasToDomain[segment]
    : segment

  if (!requestedDomain) {
    log('[proxy] No domain in path:', path)
    throw createError({
      status: 404,
      statusText: 'No proxy domain found',
      message: `No domain in proxy path: ${path}`,
    })
  }

  let targetUrl: URL
  try {
    targetUrl = new URL(`https://${requestedDomain}`)
  }
  catch (cause) {
    throw createError({
      status: 403,
      statusText: 'Domain not allowed',
      cause,
    })
  }

  const domain = targetUrl.hostname
  if (domain !== requestedDomain.toLowerCase() || !isPublicNetworkHostname(domain)) {
    log('[proxy] Rejected local or non-public target:', domain)
    throw createError({
      status: 403,
      statusText: 'Local network targets are not allowed',
    })
  }

  // Find privacy config by matching domain (exact, parent domain, or wildcard pattern)
  let perScriptInput: ProxyPrivacyInput | undefined
  for (const [configDomain, privacyInput] of Object.entries(domainPrivacy)) {
    if (matchDomain(domain, configDomain)) {
      perScriptInput = privacyInput
      break
    }
  }

  if (perScriptInput === undefined) {
    log('[proxy] Rejected: domain not in allowlist:', domain)
    throw createError({
      status: 403,
      statusText: 'Domain not allowed',
      message: `Proxy domain not in allowlist: ${domain}`,
    })
  }

  // Set the path and query without changing the approved origin.
  targetUrl.pathname = remainingPath
  if (queryIndex !== -1)
    targetUrl.search = path.slice(queryIndex)
  log('[proxy] Matched:', domain, '->', targetUrl.origin)

  // Resolve effective privacy: per-script is the base, global user override on top
  // Fail-closed: missing domain → full anonymization (most restrictive)
  const perScriptResolved = resolvePrivacy(perScriptInput ?? true)
  // Global override: when set by user, it overrides per-script field-by-field
  const privacy = globalPrivacy !== undefined
    ? mergePrivacy(perScriptResolved, globalPrivacy)
    : perScriptResolved
  const anyPrivacy = privacy.ip || privacy.userAgent || privacy.language || privacy.screen || privacy.timezone || privacy.hardware

  const originalHeaders = getRequestHeaders(event)
  const originalQuery = getQuery(event)
  const contentType = originalHeaders['content-type']?.toLowerCase() || ''
  const compressionParam = (originalQuery.compression as string) || ''
  const method = event.req.method.toUpperCase()
  const isWriteMethod = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE'
  const transformableBodyType = contentType.includes('application/x-www-form-urlencoded')
    ? 'form'
    : contentType.includes('json')
      ? 'json'
      : undefined

  // Only parse formats whose structure is known. Opaque bodies may contain binary
  // data despite a text content type, as with PostHog's gzip payloads.
  const hasOpaqueBodyEncoding = Boolean(
    originalHeaders['content-encoding']
    || contentType.includes('octet-stream')
    || (compressionParam && COMPRESSION_RE.test(compressionParam)),
  )
  const shouldTransformBody = isWriteMethod
    && anyPrivacy
    && !hasOpaqueBodyEncoding
    && transformableBodyType !== undefined

  // Strip fingerprinting from query string when any privacy flag is active
  let strippedQueryRecord: Record<string, unknown> | undefined
  if (anyPrivacy) {
    if (Object.keys(originalQuery).length > 0) {
      const { queryString, stripped } = stripQueryFingerprinting(originalQuery, privacy)
      strippedQueryRecord = stripped
      targetUrl.search = queryString
    }
  }

  const headers: Record<string, string> = {}
  const methodHeaders = method === 'GET' || method === 'HEAD'
    ? CACHE_AND_RANGE_REQUEST_HEADERS
    : method === 'OPTIONS'
      ? PREFLIGHT_REQUEST_HEADERS
      : undefined

  // Collect additional hop-by-hop headers named in the Connection header value (RFC 7230 §6.1).
  // e.g. `Connection: keep-alive, X-Custom` → also strip `X-Custom`.
  const connectionHeaderValue = originalHeaders.connection
  const connectionNamedHeaders = connectionHeaderValue
    ? new Set(connectionHeaderValue.split(',').map(h => h.trim().toLowerCase()).filter(Boolean))
    : null

  // Process headers based on per-flag privacy
  for (const [key, value] of Object.entries(originalHeaders)) {
    if (!value)
      continue
    const lowerKey = key.toLowerCase()

    if (!FORWARDED_REQUEST_HEADERS.has(lowerKey) && !methodHeaders?.has(lowerKey))
      continue

    // Headers listed in the Connection header are also hop-by-hop
    if (connectionNamedHeaders?.has(lowerKey))
      continue

    // The response loses Content-Encoding on the way back, so upstream may use only
    // encodings the network dispatcher decodes. Browsers also offer zstd.
    if (lowerKey === 'accept-encoding') {
      const decodable = toDecodableAcceptEncoding(value)
      if (decodable)
        headers[lowerKey] = decodable
      continue
    }

    // User-Agent — controlled by userAgent flag
    if (lowerKey === 'user-agent') {
      headers[key] = privacy.userAgent
        ? normalizeUserAgent(value)
        : value
      continue
    }

    // Accept-Language — controlled by language flag
    if (lowerKey === 'accept-language') {
      headers[key] = privacy.language
        ? normalizeLanguage(value)
        : value
      continue
    }

    // Client Hints (hardware flag)
    if (lowerKey === 'sec-ch-ua' || lowerKey === 'sec-ch-ua-full-version-list') {
      headers[lowerKey] = privacy.hardware
        ? value.replace(CLIENT_HINT_VERSION_RE, ';v="$1"')
        : value
      continue
    }

    // High-entropy client hints — strip when hardware flag active
    if (lowerKey === 'sec-ch-ua-platform-version' || lowerKey === 'sec-ch-ua-arch'
      || lowerKey === 'sec-ch-ua-model' || lowerKey === 'sec-ch-ua-bitness') {
      if (privacy.hardware)
        continue // strip high-entropy hints
      headers[lowerKey] = value
      continue
    }

    // Other client hints (sec-ch-ua-platform, sec-ch-ua-mobile are low entropy) — pass through
    headers[key] = value
  }

  const platform = event.context._platform
  const runtime = 'runtime' in event.req
    ? event.req.runtime
    : undefined
  const isCloudflare = (runtime !== null && typeof runtime === 'object' && 'name' in runtime && runtime.name === 'cloudflare')
    || globalThis.navigator?.userAgent === 'Cloudflare-Workers'
    || Boolean(event.context.cloudflare)
    || (platform !== null && typeof platform === 'object' && Object.hasOwn(platform, 'cloudflare'))
  const cloudflareIP = isCloudflare && !connectionNamedHeaders?.has('cf-connecting-ip')
    ? originalHeaders['cf-connecting-ip']
    : undefined
  const clientIP = cloudflareIP || getRequestIP(event, { xForwardedFor: !connectionNamedHeaders?.has('x-forwarded-for') })
  const clientAddress = clientIP && stripClientAddressPort(clientIP)
  const forwardedIP = clientAddress && (privacy.ip
    ? anonymizeIP(clientAddress)
    : clientAddress)
  if (forwardedIP)
    headers['x-forwarded-for'] = forwardedIP

  // Plausible prefers the Cloudflare visitor IP. Keep the same privacy treatment
  // on both headers and only send it to the original Plausible collection host.
  const plausibleCloudflareIP = cloudflareIP && forwardedIP && proxyConfig.plausibleDomains?.includes(domain)
    ? forwardedIP
    : undefined
  const getUpstreamHeaders = (upstream: URL, method: string, headers: Record<string, string>) =>
    plausibleCloudflareIP && method === 'POST' && upstream.hostname === domain
      ? { ...headers, 'cf-connecting-ip': plausibleCloudflareIP }
      : headers

  // GA4 geolocates by the connecting IP (this server) and ignores X-Forwarded-For.
  // `_uip` carries the same, possibly anonymized, client IP as the header instead.
  // With IP privacy on, a client-supplied `_uip` is replaced so it cannot bypass anonymization.
  const isGaCollect = GA_COLLECT_HOST_RE.test(domain) && GA_COLLECT_PATH_RE.test(remainingPath)
  if (isGaCollect && (privacy.ip || originalQuery._uip === undefined)) {
    const userIP = headers['x-forwarded-for']?.split(',')[0]?.trim()
    const params = targetUrl.search.slice(1).split('&').filter(p => p && p !== '_uip' && !p.startsWith('_uip='))
    if (userIP)
      params.push(`_uip=${encodeURIComponent(userIP)}`)
    targetUrl.search = params.join('&')
  }

  // Process request body: buffer the raw bytes once so privacy transforms can
  // decode them and redirect hops can replay the exact body upstream.
  let body: string | Record<string, unknown> | unknown[] | number | boolean | null | undefined
  let rawBody: unknown
  let rawBodyBytes: Uint8Array<ArrayBuffer> | undefined
  // When true, no safe transforms are available — the buffered bytes are forwarded as-is
  let passthroughBody = false

  if (isWriteMethod) {
    rawBodyBytes = await readBodyBytes(event)
    if (!shouldTransformBody) {
      // No safe transforms available or needed. Forward the original bytes.
      passthroughBody = true
    }
    else if (transformableBodyType === 'form') {
      const formBody = rawBodyBytes === undefined
        ? undefined
        : new TextDecoder().decode(rawBodyBytes)
      rawBody = formBody

      if (formBody != null) {
        // Preserve repeated keys while applying privacy transforms to form fields.
        const params = new URLSearchParams(formBody)
        const formRecord: Record<string, unknown> = Object.create(null)
        for (const [key, value] of params.entries()) {
          if (Object.hasOwn(formRecord, key)) {
            const existing = formRecord[key]
            formRecord[key] = Array.isArray(existing)
              ? [...existing, value]
              : [existing, value]
          }
          else {
            formRecord[key] = value
          }
        }

        const stripped = stripPayloadFingerprinting(formRecord, privacy)
        const transformedValues = new Map<string, unknown[]>()
        for (const [key, value] of Object.entries(stripped)) {
          transformedValues.set(key, Array.isArray(value)
            ? [...value]
            : [value])
        }

        const transformed = new URLSearchParams()
        for (const [key] of params.entries()) {
          const value = transformedValues.get(key)?.shift()
          if (value === undefined || value === null)
            continue
          transformed.append(key, typeof value === 'string'
            ? value
            : JSON.stringify(value))
        }
        body = transformed.toString()
      }
    }
    else {
      // JSON body with privacy transforms.
      const jsonBody = rawBodyBytes === undefined
        ? undefined
        : new TextDecoder().decode(rawBodyBytes)
      if (jsonBody !== undefined) {
        try {
          rawBody = JSON.parse(jsonBody)
        }
        catch (error) {
          throw createError({
            status: 400,
            statusText: 'Invalid JSON proxy request body',
            cause: error,
          })
        }
      }

      if (Array.isArray(rawBody)) {
        // JSON array body (e.g. batch payloads) — strip each element individually
        body = rawBody.map(item =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? stripPayloadFingerprinting(item as Record<string, unknown>, privacy)
            : item,
        )
      }
      else if (rawBody !== null && typeof rawBody === 'object') {
        // JSON object body, strip fingerprinting recursively.
        body = stripPayloadFingerprinting(rawBody as Record<string, unknown>, privacy)
      }
      else {
        // JSON primitives do not contain fingerprinting fields, but must retain JSON encoding.
        body = rawBody as string | number | boolean | null | undefined
      }
    }
  }

  // Emit hook for E2E testing — allows capturing before/after data
  await (useServerHooks().callHook as (name: string, ctx: any) => Promise<void> | void)('nuxt-scripts:proxy', {
    timestamp: Date.now(),
    path,
    targetUrl: targetUrl.href,
    method: method || 'GET',
    privacy,
    passthroughBody,
    original: {
      headers: { ...originalHeaders },
      query: originalQuery,
      body: passthroughBody
        ? '<passthrough>'
        : (rawBody ?? null),
    },
    stripped: {
      headers: getUpstreamHeaders(targetUrl, method || 'GET', headers),
      query: strippedQueryRecord ?? originalQuery,
      body: passthroughBody
        ? '<passthrough>'
        : (body ?? null),
    },
  })

  // Make the proxied request
  log('[proxy] Fetching:', targetUrl.href)

  const controller = new AbortController()
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, UPSTREAM_TIMEOUT_MS)

  // Resolve the fetch body from the buffered request bytes so redirect hops
  // can replay it.
  let fetchBody: BodyInit | undefined
  if (passthroughBody) {
    if (rawBodyBytes && rawBodyBytes.byteLength > 0)
      fetchBody = rawBodyBytes
  }
  else if (body !== undefined) {
    fetchBody = transformableBodyType === 'json'
      ? JSON.stringify(body)
      : String(body)
  }

  // A redirect hop must pass the same checks as the initial target: HTTPS on
  // the default port, no embedded credentials, a public hostname, and the
  // domain allowlist.
  const hopAllowed = (url: URL): boolean =>
    url.protocol === 'https:'
    && !url.username
    && !url.password
    && (!url.port || url.port === '443')
    && isPublicNetworkHostname(url.hostname)
    && Object.keys(domainPrivacy).some(configDomain => matchDomain(url.hostname, configDomain))

  let response: Response
  let network: Awaited<ReturnType<typeof createPublicNetworkDispatcher>> | undefined
  try {
    network = await createPublicNetworkDispatcher()
    let state: ProxyRedirectState = {
      url: targetUrl,
      method: method || 'GET',
      body: fetchBody,
      headers,
    }
    for (let redirectCount = 0; ; redirectCount++) {
      let hop: Response
      try {
        hop = await network.fetch(state.url.toString(), {
          method: state.method,
          headers: getUpstreamHeaders(state.url, state.method, state.headers),
          body: state.body,
          credentials: 'omit', // Don't send cookies to third parties
          signal: controller.signal,
          redirect: 'manual',
        })
      }
      catch (err) {
        log('[proxy] Upstream error:', err)
        throw upstreamFetchError(err, timedOut)
      }
      log('[proxy] Response:', hop.status, hop.statusText)

      if (!isUpstreamRedirect(hop.status)) {
        response = hop
        break
      }

      // Follow the redirect only after the hop passes the initial target's checks.
      let next: ProxyRedirectState
      try {
        next = resolveProxyRedirect(hop, state, redirectCount, hopAllowed)
      }
      catch (err) {
        await hop.body?.cancel(err as Error).catch(cancelError => Object.assign(err as Error, { cleanupError: cancelError }))
        throw err
      }
      const redirectDiscarded = new Error('Upstream redirect response body discarded')
      await hop.body?.cancel(redirectDiscarded).catch(cancelError => Object.assign(redirectDiscarded, { cause: cancelError }))
      log('[proxy] Following redirect:', next.url.toString())
      state = next
    }
    clearTimeout(timeoutId)
  }
  catch (err) {
    clearTimeout(timeoutId)
    await closePublicNetworkDispatcher(network, err)
    throw err
  }
  log('[proxy] Upstream settled:', response.status)

  // Headers named by Connection are hop-by-hop too, including non-standard names.
  const responseConnectionHeaders = new Set(
    (response.headers.get('connection') || '')
      .split(',')
      .map(header => header.trim().toLowerCase())
      .filter(Boolean),
  )

  // Forward response headers except hop-by-hop, framing, compression, and cookies.
  response.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase()
    if (!SKIP_RESPONSE_HEADERS.has(lowerKey) && !responseConnectionHeaders.has(lowerKey)) {
      event.res.headers.set(key, value)
    }
  })

  // This route can expose broad vendor hosts under the application's origin.
  // Sandbox direct document navigations while preserving subresource responses.
  event.res.headers.set('Content-Security-Policy', 'sandbox; default-src \'none\'; base-uri \'none\'; form-action \'none\'')
  event.res.headers.set('X-Content-Type-Options', 'nosniff')

  setResponseStatus(event, response.status, response.statusText)

  if (!response.body) {
    await closePublicNetworkDispatcher(network)
    return null
  }

  // Stream rather than buffering potentially large upstream responses. This lowers
  // memory pressure and lets the browser receive headers and chunks immediately.
  const guardedBody = withResponseBodyIdleTimeout(response.body, UPSTREAM_TIMEOUT_MS, () => controller.abort())
  const reader = guardedBody.getReader()
  const ownedNetwork = network
  let closed = false
  const close = async (error?: unknown) => {
    if (closed)
      return
    closed = true
    await closePublicNetworkDispatcher(ownedNetwork, error)
  }
  const bodyStream = new ReadableStream<Uint8Array>({
    async pull(stream) {
      const chunk = await reader.read().catch(async (error) => {
        await close(error)
        throw error
      })
      if (chunk.done) {
        await close()
        stream.close()
      }
      else {
        stream.enqueue(chunk.value)
      }
    },
    async cancel(reason) {
      try {
        await reader.cancel(reason)
      }
      finally {
        await close(reason)
      }
    },
  })
  return new Response(bodyStream, {
    status: response.status,
    statusText: response.statusText,
    headers: event.res.headers,
  })
})
