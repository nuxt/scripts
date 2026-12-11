import type { FetchResponse } from 'ofetch'
import { Buffer } from 'node:buffer'
import { createFetch } from 'ofetch'
import { hash } from 'ohash'
import { defineCachedFunction } from '#nuxt-scripts/nitro'
import { NUXT_SCRIPTS_CACHE_BASE } from './cache-config'
import { closePublicNetworkDispatcher, createPublicNetworkDispatcher, isPublicNetworkHostname } from './network-host'

/**
 * Server-side caches for upstream proxy fetches.
 *
 * ## Why
 *
 * The same upstream resource is often requested under slightly different proxy
 * URLs across renders. Caching the *upstream response*, keyed on the inner
 * resource URL or normalized param set, dedupes those fetches across
 * every request that resolves to the same upstream.
 *
 * ## Binary payloads
 *
 * Image/blob responses are stored as base64 strings so they round-trip cleanly
 * through every unstorage driver (memory, filesystem, redis, cloudflare kv).
 * The 33% size overhead is tolerable; the alternative is relying on each driver
 * to preserve Buffer/ArrayBuffer which is not universal.
 */

export interface CachedBinaryResponse {
  base64: string
  contentType: string | null
}

export interface CachedBinaryFetchOptions {
  headers?: Record<string, string>
  timeout?: number
  redirect?: 'follow' | 'manual'
  ignoreResponseError?: boolean
}

export interface CachedBinaryFetchConfig {
  /** Validate the initial URL and every redirect before requesting it. */
  allowUrl?: (url: URL) => boolean
  /** Reject invalid payload types before reading or caching the response body. */
  allowContentType?: (contentType: string) => boolean
  maxRedirects?: number
  /** Maximum decoded response size stored in cache. Defaults to 10 MiB. */
  maxResponseBytes?: number
}

export interface CachedJsonFetchConfig<T> {
  /** Validate the initial URL and every redirect before requesting it. */
  allowUrl: (url: URL) => boolean
  maxRedirects?: number
  responseType?: 'json' | 'text'
  contentTypePrefixes?: string[]
  /** Maximum decoded response size stored in cache. Defaults to 2 MiB. */
  maxResponseBytes?: number
  /**
   * Runs before caching. Throw to reject an invalid upstream response. The
   * failure is replayed for up to `UPSTREAM_FAILURE_MAX_AGE` seconds.
   */
  validateResponse?: (data: T) => void
  /**
   * Serve an expired entry while it refreshes in the background. Defaults to
   * `true`. Set `false` when a stale entry must never outlive `maxAge`: the
   * request then waits for the refresh, and a failed refresh reaches the caller.
   */
  staleWhileRevalidate?: boolean
}

export interface CachedBinaryResult extends CachedBinaryResponse {
  body: Buffer
  status: number
}

interface BoundedBodyOptions {
  maxBytes: number
  timeoutMs: number
}

type RedirectPolicy = Pick<CachedBinaryFetchConfig, 'allowUrl' | 'maxRedirects'>

interface BoundedUpstreamFetchOptions extends RedirectPolicy {
  allowContentType?: (contentType: string) => boolean
  contentTypePrefixes?: string[]
  headers?: Record<string, string>
  ignoreResponseError: boolean
  maxResponseBytes: number
  redirect: 'follow' | 'manual'
  timeoutMs: number
}

interface BoundedUpstreamResponse {
  contentType: string | null
  data: Uint8Array
  status: number
}

const DEFAULT_BINARY_MAX_RESPONSE_BYTES = 10 * 1024 * 1024
const DEFAULT_JSON_MAX_RESPONSE_BYTES = 2 * 1024 * 1024
const TIMEOUT_ERROR_NAMES = new Set([
  'AbortError',
  'BodyTimeoutError',
  'HeadersTimeoutError',
  'TimeoutError',
])
const DEFAULT_UPSTREAM_TIMEOUT_MS = 10000
const MAX_TRACKED_FAILURES = 512

/** How long a failed upstream fetch is replayed before the upstream is tried again. */
export const UPSTREAM_FAILURE_MAX_AGE = 60

export function isSafeHttpsUrl(url: URL): boolean {
  return url.protocol === 'https:'
    && !url.username
    && !url.password
    && (!url.port || url.port === '443')
    && isPublicNetworkHostname(url.hostname)
}

function upstreamError(message: string, statusCode: number, statusMessage: string, cause?: unknown): Error {
  return Object.assign(new Error(message, cause === undefined
    ? undefined
    : { cause }), {
    statusCode,
    statusMessage,
  })
}

/**
 * Transport failures (DNS, reset connection, timeout) carry no status, so they
 * would surface as a 500 and read as a defect in the app hosting the proxy.
 */
function asUpstreamError(error: unknown): Error {
  if (typeof (error as { statusCode?: unknown } | null)?.statusCode === 'number')
    return error as Error
  const timedOut = isTimeoutError(error)
  return upstreamError(
    `Upstream request failed: ${(error as Error | null)?.message || 'unknown error'}`,
    timedOut ? 504 : 502,
    timedOut ? 'Gateway Timeout' : 'Upstream request failed',
    error,
  )
}

function isTimeoutError(error: unknown): boolean {
  const candidate = error as { name?: string, cause?: { name?: string, code?: string } } | null
  const code = candidate?.cause?.code
  return TIMEOUT_ERROR_NAMES.has(candidate?.name || '')
    || TIMEOUT_ERROR_NAMES.has(candidate?.cause?.name || '')
    || (typeof code === 'string' && code.includes('TIMEOUT'))
}

/**
 * Short-lived replay of the last failure for a cache key.
 *
 * Nitro stores nothing when the resolver throws, so an upstream that keeps
 * refusing a resource (rate limit, login wall, deleted post) is re-fetched on
 * every request. Each attempt raises a server error, and the retries deepen the
 * rate limit that caused them.
 *
 * The gate sits inside the cached resolver, so a replayed failure leaves the
 * cache untouched. A resource that was fetched successfully once is still
 * served stale by stale-while-revalidate while its upstream is down.
 */
function createFailureGate(maxAge: number) {
  const failures = new Map<string, { until: number, error: { message: string, statusCode: number, statusMessage: string } }>()
  const failureWindow = Math.min(UPSTREAM_FAILURE_MAX_AGE, maxAge) * 1000

  return {
    replay(key: string): void {
      const failure = failures.get(key)
      if (!failure)
        return
      if (Date.now() >= failure.until) {
        failures.delete(key)
        return
      }
      throw upstreamError(failure.error.message, failure.error.statusCode, failure.error.statusMessage)
    },
    record(key: string, error: unknown): void {
      const failure = error as Error & { statusCode?: number, statusMessage?: string }
      // Insertion order is eviction order; the oldest key is the least useful.
      if (failures.size >= MAX_TRACKED_FAILURES)
        failures.delete(failures.keys().next().value!)
      failures.set(key, {
        until: Date.now() + failureWindow,
        error: {
          message: failure?.message || 'Upstream request failed',
          statusCode: failure?.statusCode ?? 502,
          statusMessage: failure?.statusMessage || 'Upstream request failed',
        },
      })
    },
  }
}

function resolveMaxResponseBytes(value: number | undefined, fallback: number): number {
  const maxBytes = value ?? fallback
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0)
    throw new TypeError('maxResponseBytes must be a non-negative safe integer')
  return maxBytes
}

async function cancelBody(body: ReadableStream<Uint8Array> | null | undefined, error?: Error): Promise<void> {
  if (!body)
    return
  await body.cancel(error).catch((cancelError) => {
    if (error) {
      Object.assign(error, { cause: cancelError })
      return
    }
    throw cancelError
  })
}

async function readBoundedResponseBody(
  body: ReadableStream<Uint8Array> | null | undefined,
  options: BoundedBodyOptions,
): Promise<Uint8Array> {
  if (!body)
    return new Uint8Array()

  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeoutError = upstreamError('Upstream response body timed out', 504, 'Gateway Timeout')
  const timeout = options.timeoutMs > 0
    ? new Promise<never>((_resolve, reject) => {
        timeoutId = setTimeout(() => {
          reject(timeoutError)
          void reader.cancel(timeoutError).catch(cancelError => Object.assign(timeoutError, { cause: cancelError }))
        }, options.timeoutMs)
      })
    : undefined

  try {
    while (true) {
      const result = await (timeout
        ? Promise.race([
            reader.read(),
            timeout,
          ])
        : reader.read())
      if (result.done)
        break

      size += result.value.byteLength
      if (size > options.maxBytes) {
        const error = upstreamError(
          `Upstream response exceeded ${options.maxBytes} bytes`,
          502,
          'Upstream response too large',
        )
        await reader.cancel(error).catch(cancelError => Object.assign(error, { cause: cancelError }))
        throw error
      }
      chunks.push(result.value)
    }
  }
  finally {
    if (timeoutId !== undefined)
      clearTimeout(timeoutId)
  }

  const data = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    data.set(chunk, offset)
    offset += chunk.byteLength
  }
  return data
}

async function rejectResponse(
  response: FetchResponse<ReadableStream<Uint8Array>>,
  error: Error,
): Promise<never> {
  await cancelBody(response._data, error)
  throw error
}

function parseUpstreamUrl(url: string): URL {
  try {
    return new URL(url)
  }
  catch (cause) {
    throw upstreamError('Upstream URL is invalid', 400, 'Invalid upstream URL', cause)
  }
}

function assertAllowedUrl(url: URL, allowUrl: ((url: URL) => boolean) | undefined): void {
  if (allowUrl && !allowUrl(url))
    throw upstreamError('Upstream URL is not allowed', 403, 'Upstream URL not allowed')
}

function resolveRedirect(
  response: Pick<Response, 'headers' | 'status'>,
  currentUrl: URL,
  redirectCount: number,
  policy: RedirectPolicy,
): URL | undefined {
  if (response.status < 300 || response.status >= 400 || response.status === 304)
    return

  const location = response.headers.get('location')
  if (!location)
    throw upstreamError('Upstream redirect has no Location header', 502, 'Invalid upstream redirect')
  if (redirectCount >= (policy.maxRedirects ?? 5))
    throw upstreamError('Upstream redirect limit exceeded', 502, 'Too many upstream redirects')

  let nextUrl: URL
  try {
    nextUrl = new URL(location, currentUrl)
  }
  catch (cause) {
    throw upstreamError('Upstream redirect URL is invalid', 502, 'Invalid upstream redirect', cause)
  }
  assertAllowedUrl(nextUrl, policy.allowUrl)
  return nextUrl
}

async function fetchBoundedUpstream(
  url: string,
  options: BoundedUpstreamFetchOptions,
): Promise<BoundedUpstreamResponse> {
  let currentUrl = parseUpstreamUrl(url)
  assertAllowedUrl(currentUrl, options.allowUrl)
  if (options.redirect === 'follow' && !options.allowUrl)
    throw new Error('Automatic redirects require an allowUrl redirect policy')

  const network = await createPublicNetworkDispatcher()
  let primaryError: unknown

  try {
    const safeFetch = createFetch({ fetch: network.fetch })
    for (let redirectCount = 0; ; redirectCount++) {
      const response = await safeFetch.raw(currentUrl.toString(), {
        responseType: 'stream',
        timeout: options.timeoutMs,
        redirect: 'manual',
        ignoreResponseError: true,
        headers: options.headers,
      }) as FetchResponse<ReadableStream<Uint8Array>>

      if (options.redirect === 'follow') {
        let nextUrl: URL | undefined
        try {
          nextUrl = resolveRedirect(response, currentUrl, redirectCount, options)
        }
        catch (error) {
          await rejectResponse(response, error as Error)
        }
        if (nextUrl) {
          await cancelBody(response._data)
          currentUrl = nextUrl
          continue
        }
      }

      if (!options.ignoreResponseError && response.status >= 400 && response.status < 600) {
        // An upstream 5xx is the upstream's fault, not ours. Mirroring it would
        // report the app hosting this proxy as broken, so it becomes a 502.
        const upstreamFault = response.status >= 500
        await rejectResponse(response, upstreamError(
          `Upstream request failed with status ${response.status}`,
          upstreamFault ? 502 : response.status,
          upstreamFault
            ? 'Upstream request failed'
            : (response.statusText || 'Upstream request failed'),
        ))
      }

      const contentType = response.headers.get('content-type')
      const isRedirect = response.status >= 300 && response.status < 400 && response.status !== 304
      if (!isRedirect && (options.allowContentType || options.contentTypePrefixes?.length)) {
        const normalizedContentType = contentType?.split(';', 1)[0]?.trim().toLowerCase()
        if (options.contentTypePrefixes?.length
          && (!normalizedContentType || !options.contentTypePrefixes.some(prefix => normalizedContentType.startsWith(prefix)))) {
          await rejectResponse(
            response,
            upstreamError('Upstream response content type is not allowed', 415, 'Unsupported upstream content type'),
          )
        }
        if (options.allowContentType && (!normalizedContentType || !options.allowContentType(normalizedContentType))) {
          await rejectResponse(
            response,
            upstreamError('Upstream response content type is not allowed', 415, 'Unsupported upstream content type'),
          )
        }
      }

      const data = await readBoundedResponseBody(response._data, {
        maxBytes: options.maxResponseBytes,
        timeoutMs: options.timeoutMs,
      })
      return { contentType, data, status: response.status }
    }
  }
  catch (error) {
    primaryError = asUpstreamError(error)
    throw primaryError
  }
  finally {
    await closePublicNetworkDispatcher(network, primaryError)
  }
}

/**
 * Cache upstream binary/image fetches. Returns a helper that restores the
 * response body as a Buffer so the handler can pipe it straight to the client.
 */
export function createCachedBinaryFetch(
  name: string,
  maxAge: number,
  config: CachedBinaryFetchConfig = {},
): (url: string, opts?: CachedBinaryFetchOptions) => Promise<CachedBinaryResult> {
  const maxResponseBytes = resolveMaxResponseBytes(config.maxResponseBytes, DEFAULT_BINARY_MAX_RESPONSE_BYTES)
  const failureGate = createFailureGate(maxAge)
  const cacheKey = (url: string, opts?: CachedBinaryFetchOptions) => {
    if (!opts)
      return hash(url)
    // Vary on headers + redirect mode — callers with different user agents
    // or redirect policies may get different upstream responses.
    const parts = [url]
    if (opts.headers) {
      const entries = Object.entries(opts.headers).sort(([a], [b]) => a.localeCompare(b))
      for (const [k, v] of entries)
        parts.push(`${k}=${v}`)
    }
    if (opts.redirect)
      parts.push(`redirect=${opts.redirect}`)
    if (opts.ignoreResponseError !== undefined)
      parts.push(`ignoreResponseError=${opts.ignoreResponseError}`)
    return hash(parts)
  }
  // The gate replays a failure, and a timeout is one. A caller that allows the
  // upstream longer must not inherit a shorter caller's 504, so the gate keys
  // on the timeout as well. The cache key stays as it is: a stored response is
  // just as valid however long the caller was willing to wait for it.
  const gateKey = (url: string, opts?: CachedBinaryFetchOptions) =>
    `${cacheKey(url, opts)}:${opts?.timeout ?? DEFAULT_UPSTREAM_TIMEOUT_MS}`
  const cached = defineCachedFunction(
    async (url: string, opts?: CachedBinaryFetchOptions): Promise<CachedBinaryResponse & { status: number }> => {
      const key = gateKey(url, opts)
      failureGate.replay(key)
      const response = await fetchBoundedUpstream(url, {
        allowContentType: config.allowContentType,
        allowUrl: config.allowUrl,
        headers: opts?.headers,
        ignoreResponseError: opts?.ignoreResponseError ?? false,
        maxRedirects: config.maxRedirects,
        maxResponseBytes,
        redirect: opts?.redirect ?? (config.allowUrl ? 'follow' : 'manual'),
        timeoutMs: opts?.timeout ?? DEFAULT_UPSTREAM_TIMEOUT_MS,
      }).catch((error) => {
        failureGate.record(key, error)
        throw error
      })
      return {
        base64: response.data.byteLength
          ? Buffer.from(response.data).toString('base64')
          : '',
        contentType: response.contentType,
        status: response.status,
      }
    },
    {
      base: NUXT_SCRIPTS_CACHE_BASE,
      name,
      maxAge,
      swr: true,
      staleMaxAge: maxAge,
      getKey: cacheKey,
    },
  )
  return async (url, opts) => {
    const result = await cached(url, opts)
    return {
      ...result,
      body: result.base64
        ? Buffer.from(result.base64, 'base64')
        : Buffer.alloc(0),
    }
  }
}

/**
 * Cache upstream JSON/text fetches. `getKey` is caller-controlled so handlers
 * can normalize on whichever inner params identify the resource (tweet ID,
 * post URL, query hash). The normalized value is hashed before it reaches
 * Nitro storage because raw URLs can contain reserved key characters.
 */
export function createCachedJsonFetch<T>(
  name: string,
  maxAge: number,
  getKey: (url: string, opts?: { headers?: Record<string, string> }) => string,
  config: CachedJsonFetchConfig<T>,
): (url: string, opts?: { headers?: Record<string, string>, timeout?: number }) => Promise<T> {
  const maxResponseBytes = resolveMaxResponseBytes(config.maxResponseBytes, DEFAULT_JSON_MAX_RESPONSE_BYTES)
  const failureGate = createFailureGate(maxAge)
  const cacheKey = (url: string, opts?: { headers?: Record<string, string> }) => hash(getKey(url, opts))
  // See `createCachedBinaryFetch`: the gate keys on the timeout, the cache does not.
  const gateKey = (url: string, opts?: { headers?: Record<string, string>, timeout?: number }) =>
    `${cacheKey(url, opts)}:${opts?.timeout ?? DEFAULT_UPSTREAM_TIMEOUT_MS}`
  return defineCachedFunction(
    async (url: string, opts?: { headers?: Record<string, string>, timeout?: number }) => {
      const key = gateKey(url, opts)
      failureGate.replay(key)
      const response = await fetchBoundedUpstream(url, {
        allowUrl: config.allowUrl,
        contentTypePrefixes: config.contentTypePrefixes,
        headers: opts?.headers,
        ignoreResponseError: false,
        maxRedirects: config.maxRedirects,
        maxResponseBytes,
        redirect: 'follow',
        timeoutMs: opts?.timeout ?? DEFAULT_UPSTREAM_TIMEOUT_MS,
      }).catch((error) => {
        failureGate.record(key, error)
        throw error
      })
      const text = new TextDecoder().decode(response.data)
      let data: T
      if (config.responseType === 'text') {
        data = text as T
      }
      else {
        try {
          data = JSON.parse(text) as T
        }
        catch (cause) {
          throw upstreamError('Upstream response is not valid JSON', 502, 'Invalid upstream response', cause)
        }
      }
      try {
        config.validateResponse?.(data)
      }
      catch (error) {
        failureGate.record(key, error)
        throw error
      }
      return data
    },
    {
      base: NUXT_SCRIPTS_CACHE_BASE,
      name,
      maxAge,
      swr: config.staleWhileRevalidate ?? true,
      staleMaxAge: maxAge,
      getKey: cacheKey,
    },
  )
}
