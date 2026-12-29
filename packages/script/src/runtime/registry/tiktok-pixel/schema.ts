import { boolean, literal, object, optional, string, union } from 'valibot'

export const TikTokPixelOptions = object({
  /**
   * Your TikTok Pixel ID.
   * @see https://ads.tiktok.com/help/article/get-started-pixel
   */
  id: string(),
  /**
   * Whether to automatically track a page view on initialization.
   * @default true
   */
  trackPageView: optional(boolean()),
  /**
   * Default consent state, applied before `ttq('init', id)`.
   * - `'granted'` fires `ttq.grantConsent()`
   * - `'denied'` fires `ttq.revokeConsent()`
   * - `'hold'` fires `ttq.holdConsent()` to defer until an explicit update
   * @see https://business-api.tiktok.com/portal/docs?id=1739585600931842
   */
  defaultConsent: optional(union([literal('granted'), literal('denied'), literal('hold')])),
  /**
   * Data residency region for the Pixel SDK.
   * - `'global'` (default) -> `analytics.tiktok.com`
   * - `'us'` -> `analytics.us.tiktok.com` (US enterprise data residency)
   */
  region: optional(union([literal('global'), literal('us')])),
})
