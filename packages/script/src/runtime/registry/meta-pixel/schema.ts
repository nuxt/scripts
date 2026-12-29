import { boolean, literal, number, object, optional, string, union } from 'valibot'

export const MetaPixelOptions = object({
  /**
   * Your Meta (Facebook) Pixel ID.
   * @see https://developers.facebook.com/docs/meta-pixel/get-started
   */
  id: union([string(), number()]),
  /**
   * Default consent state. `'granted'` fires `fbq('consent', 'grant')`,
   * `'denied'` fires `fbq('consent', 'revoke')`, both called before `fbq('init', id)`.
   * @see https://www.facebook.com/business/help/1151321516677370
   */
  defaultConsent: optional(union([literal('granted'), literal('denied')])),
  /**
   * Whether to automatically track a page view on initialization. Disable this
   * to send your own `fbq('track', 'PageView', …, { eventID })`, for example
   * for Conversions API deduplication.
   * @default true
   */
  trackPageView: optional(boolean()),
})
