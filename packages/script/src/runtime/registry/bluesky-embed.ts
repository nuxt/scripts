import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { BlueskyEmbedOptions } from './schemas'

export { BlueskyEmbedOptions }

export interface BlueskyEmbedPostData {
  uri: string
  cid: string
  author: {
    did: string
    handle: string
    displayName: string
    avatar: string
    labels: Array<{ val: string }>
    verification?: {
      verifiedStatus: string
    }
  }
  record: {
    $type: string
    createdAt: string
    text: string
    langs?: string[]
    facets?: Array<{
      features: Array<{
        $type: string
        uri?: string
        did?: string
        tag?: string
      }>
      index: {
        byteStart: number
        byteEnd: number
      }
    }>
    embed?: {
      $type: string
      images?: Array<{
        alt: string
        image: { ref: { $link: string }, mimeType: string, size: number }
        aspectRatio?: { width: number, height: number }
      }>
      external?: {
        uri: string
        title: string
        description: string
        thumb?: { ref: { $link: string }, mimeType: string, size: number }
      }
    }
  }
  embed?: {
    $type: string
    images?: Array<{
      thumb: string
      fullsize: string
      alt: string
      aspectRatio?: { width: number, height: number }
    }>
    external?: {
      uri: string
      title: string
      description: string
      thumb?: string
    }
  }
  likeCount: number
  repostCount: number
  replyCount: number
  quoteCount: number
  indexedAt: string
  labels: Array<{ val: string }>
}

export type BlueskyEmbedInput = RegistryScriptInput<typeof BlueskyEmbedOptions, false, false>

const BSKY_POST_URL_RE = /bsky\.app\/profile\/([^/]+)\/post\/([^/?]+)/

/**
 * Extract the handle/DID and post rkey from a Bluesky post URL
 */
export function extractBlueskyPostId(url: string): { actor: string, rkey: string } | undefined {
  const match = url.match(BSKY_POST_URL_RE)
  if (!match)
    return undefined
  return { actor: match[1]!, rkey: match[2]! }
}

/**
 * Format a Bluesky post date for display
 */
export function formatBlueskyDate(dateString: string): string {
  const date = new Date(dateString)
  const time = date.toLocaleString('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    hour12: true,
    timeZone: 'UTC',
  })
  const month = date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  return `${time} · ${month} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
}

/**
 * Format a number for display (e.g., 1234 -> 1.2K)
 */
export function formatCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`
  }
  return count.toString()
}

/**
 * Convert Bluesky facets (byte-range rich text annotations) to HTML
 */
export function facetsToHtml(text: string, facets?: BlueskyEmbedPostData['record']['facets']): string {
  if (!facets?.length)
    return escapeHtml(text)

  // Convert string to byte array for correct byte-offset slicing
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const bytes = encoder.encode(text)

  // Sort facets by byte start position
  const sorted = facets.toSorted((a, b) => a.index.byteStart - b.index.byteStart)

  const parts: string[] = []
  let lastEnd = 0

  for (const facet of sorted) {
    // Add plain text before this facet
    if (facet.index.byteStart > lastEnd) {
      parts.push(escapeHtml(decoder.decode(bytes.slice(lastEnd, facet.index.byteStart))))
    }

    const facetText = escapeHtml(decoder.decode(bytes.slice(facet.index.byteStart, facet.index.byteEnd)))

    // One facet renders its text once, linked by the first feature with a safe href
    const href = facet.features.map(facetHref).find(Boolean)
    parts.push(href
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${facetText}</a>`
      : facetText)

    lastEnd = facet.index.byteEnd
  }

  // Add remaining text
  if (lastEnd < bytes.length) {
    parts.push(escapeHtml(decoder.decode(bytes.slice(lastEnd))))
  }

  return parts.join('')
}

// The lexicon allows any URI scheme, so only http and https become links
const HTTP_URL_RE = /^https?:\/\//i

function facetHref(feature: NonNullable<BlueskyEmbedPostData['record']['facets']>[number]['features'][number]): string | undefined {
  if (feature.$type === 'app.bsky.richtext.facet#link' && feature.uri) {
    return HTTP_URL_RE.test(feature.uri)
      ? feature.uri
      : undefined
  }
  if (feature.$type === 'app.bsky.richtext.facet#mention' && feature.did)
    return `https://bsky.app/profile/${feature.did}`
  if (feature.$type === 'app.bsky.richtext.facet#tag' && feature.tag)
    return `https://bsky.app/hashtag/${feature.tag}`
}

const AMP_RE = /&/g
const LT_RE = /</g
const GT_RE = />/g
const QUOT_RE = /"/g

function escapeHtml(str: string): string {
  return str
    .replace(AMP_RE, '&amp;')
    .replace(LT_RE, '&lt;')
    .replace(GT_RE, '&gt;')
    .replace(QUOT_RE, '&quot;')
}
