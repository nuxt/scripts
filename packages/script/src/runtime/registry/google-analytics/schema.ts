import { array, object, optional, string, union } from 'valibot'
import { gcmConsentState } from '../_consent-schema.ts'

export const GoogleAnalyticsOptions = object({
  /**
   * The GA4 measurement ID.
   * @example 'G-XXXXXXXX'
   * @see https://developers.google.com/analytics/devguides/collection/gtagjs
   */
  id: optional(string()),
  /**
   * Global name for the dataLayer variable.
   * @default 'dataLayer'
   * @see https://developers.google.com/analytics/devguides/collection/gtagjs/setting-up-gtag#rename_the_data_layer
   */
  l: optional(string()),
  /**
   * Default GCMv2 consent state(s) fired as `gtag('consent', 'default', state)` before
   * `gtag('js', ...)`. Pass an array to fire multiple defaults — for example, different
   * defaults per `region` (more specific regions override broader ones at runtime).
   * @see https://developers.google.com/tag-platform/security/guides/consent?consentmode=advanced#region-specific-behavior
   */
  defaultConsent: optional(union([gcmConsentState, array(gcmConsentState)])),
})
