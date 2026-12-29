import { object, optional, string } from 'valibot'

export const BlueskyEmbedOptions = object({
  /**
   * The Bluesky post URL to embed.
   * @example 'https://bsky.app/profile/bsky.app/post/3mgnwwvj3u22a'
   */
  postUrl: string(),
  /**
   * Custom API endpoint for fetching post data.
   * @default '/_scripts/embed/bluesky'
   */
  apiEndpoint: optional(string()),
  /**
   * Custom image proxy endpoint.
   * @default '/_scripts/embed/bluesky-image'
   */
  imageProxyEndpoint: optional(string()),
})
