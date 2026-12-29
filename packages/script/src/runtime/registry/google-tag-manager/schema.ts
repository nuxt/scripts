import { array, boolean, literal, object, optional, string, union } from 'valibot'
import { gcmConsentState } from '../_consent-schema.ts'

/**
 * GTM configuration options with improved documentation
 */
export const GoogleTagManagerOptions = object({
  /**
   * GTM container ID (format: GTM-XXXXXX)
   * @see https://developers.google.com/tag-platform/tag-manager/web#install-the-container
   */
  id: string(),

  /**
   * Optional dataLayer variable name
   * @default 'dataLayer'
   * @see https://developers.google.com/tag-platform/tag-manager/web/datalayer#rename_the_data_layer
   */
  l: optional(string()),

  /**
   * Authentication token for environment-specific container versions
   * @see https://support.google.com/tagmanager/answer/6328337
   */
  auth: optional(string()),

  /**
   * Preview environment name
   * @see https://support.google.com/tagmanager/answer/6328337
   */
  preview: optional(string()),

  /** Forces GTM cookies to take precedence when true */
  cookiesWin: optional(union([boolean(), literal('x')])),

  /**
   * Enables debug mode when true
   * @see https://support.google.com/tagmanager/answer/6107056
   */
  debug: optional(union([boolean(), literal('x')])),

  /**
   * No Personal Advertising - disables advertising features when true
   * @see https://developers.google.com/tag-platform/tag-manager/templates/consent-apis
   */
  npa: optional(union([boolean(), literal('1')])),

  /** Custom dataLayer name (alternative to "l" property) */
  dataLayer: optional(string()),

  /**
   * Environment name for environment-specific container
   * @see https://support.google.com/tagmanager/answer/6328337
   */
  envName: optional(string()),

  /** Referrer policy for analytics requests */
  authReferrerPolicy: optional(string()),

  /**
   * Default GCMv2 consent state(s) fired as `['consent','default', state]` onto the dataLayer
   * before the `gtm.js` event. Pass an array to fire multiple defaults — for example,
   * different defaults per `region` (more specific regions override broader ones at runtime).
   * @see https://developers.google.com/tag-platform/tag-manager/templates/consent-apis
   * @see https://developers.google.com/tag-platform/security/guides/consent?consentmode=advanced#region-specific-behavior
   */
  defaultConsent: optional(union([gcmConsentState, array(gcmConsentState)])),
})
