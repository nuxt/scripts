import { boolean, minLength, object, optional, pipe, string } from 'valibot'

export const CloudflareWebAnalyticsOptions = object({
  /**
   * The Cloudflare Web Analytics token.
   * @see https://developers.cloudflare.com/analytics/web-analytics/get-started/
   */
  token: pipe(string(), minLength(32)),
  /**
   * Cloudflare Web Analytics enables measuring SPAs automatically by overriding the History API's pushState function
   * and listening to the onpopstate. Hash-based router is not supported.
   *
   * @default true
   * @see https://developers.cloudflare.com/analytics/web-analytics/get-started/#spa-tracking
   */
  spa: optional(boolean()),
})
