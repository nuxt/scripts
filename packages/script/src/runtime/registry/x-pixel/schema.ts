import { object, optional, string } from 'valibot'

export const XPixelOptions = object({
  /**
   * Your X (Twitter) Pixel ID.
   * @see https://business.twitter.com/en/help/campaign-measurement-and-analytics/conversion-tracking-for-websites.html
   */
  id: string(),
  /**
   * The X Pixel script version.
   * @default '1.1'
   */
  version: optional(string()),
})
