import { boolean, object, optional, string } from 'valibot'
import { consentCategoryValue } from '../_consent-schema.ts'

export const BingUetOptions = object({
  /**
   * Your Bing UET tag ID.
   * @see https://help.ads.microsoft.com/#apex/ads/en/56682/2-500
   */
  id: string(),
  /**
   * Enable automatic SPA page tracking.
   * @default true
   */
  enableAutoSpaTracking: optional(boolean()),
  /**
   * Default consent state fired as `uetq.push('consent', 'default', ...)` before UET init.
   * @see https://help.ads.microsoft.com/#apex/ads/en/60119/1-500
   */
  defaultConsent: optional(object({
    ad_storage: optional(consentCategoryValue),
  })),
})
