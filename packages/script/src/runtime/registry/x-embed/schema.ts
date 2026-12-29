import { object, optional, string } from 'valibot'

export const XEmbedOptions = object({
  /**
   * The tweet ID to embed.
   * @example '1754336034228171055'
   * @see https://developer.x.com/en/docs/twitter-for-websites/embedded-tweets/overview
   */
  tweetId: string(),
  /**
   * Optional: Custom API endpoint for fetching tweet data.
   * @default '/_scripts/embed/x'
   */
  apiEndpoint: optional(string()),
  /**
   * Optional: Custom image proxy endpoint.
   * @default '/_scripts/embed/x-image'
   */
  imageProxyEndpoint: optional(string()),
})
