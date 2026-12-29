import { boolean, object, optional, string } from 'valibot'

export const GoogleAdsenseOptions = object({
  /**
   * The Google Adsense ID.
   * @example 'ca-pub-XXXXXXXXXXXXXXXX'
   */
  client: optional(string()),
  /**
   * Enable or disable Auto Ads.
   * @default false
   * @see https://support.google.com/adsense/answer/9261805
   */
  autoAds: optional(boolean()),
})
