import { literal, object, optional, string, union } from 'valibot'

export const MixpanelAnalyticsOptions = object({
  /**
   * Your Mixpanel project token.
   * @see https://docs.mixpanel.com/docs/tracking-methods/sdks/javascript#1-initialize-the-library
   */
  token: string(),
  /**
   * Default tracking-consent state for Mixpanel.
   * - `'opt-out'`: passed as `opt_out_tracking_by_default: true` to `mixpanel.init`, so tracking is suppressed from the first call.
   * - `'opt-in'`: queued via `mixpanel.push(['opt_in_tracking'])` so the real SDK runs it immediately after load.
   * @see https://docs.mixpanel.com/docs/privacy/opt-out-of-tracking
   */
  defaultConsent: optional(union([literal('opt-in'), literal('opt-out')])),
})
