import { any, boolean, literal, object, optional, record, string, union } from 'valibot'

export const PostHogOptions = object({
  /**
   * Your PostHog project API key.
   * @see https://posthog.com/docs/libraries/js#usage
   */
  apiKey: string(),
  /**
   * Your PostHog data region.
   * @default 'us'
   * @see https://posthog.com/docs/libraries/js#config
   */
  region: optional(union([literal('us'), literal('eu')])),
  /**
   * Custom API host URL. Overrides the default derived from `region`.
   * Useful for self-hosted instances or reverse proxies.
   */
  apiHost: optional(string()),
  /**
   * Enable autocapture of clicks, form submissions, and page views.
   * @default true
   */
  autocapture: optional(boolean()),
  /**
   * Capture page views automatically. Set to `'history_change'` to only capture on history changes.
   * @default true
   */
  capturePageview: optional(union([boolean(), literal('history_change')])),
  /**
   * Capture page leave events automatically.
   * @default true
   */
  capturePageleave: optional(boolean()),
  /**
   * Disable session recording.
   */
  disableSessionRecording: optional(boolean()),
  /**
   * Additional PostHog configuration options passed directly to `posthog.init()`.
   * @see https://posthog.com/docs/libraries/js#config
   */
  config: optional(record(string(), any())),
  /**
   * Default capture-consent state for PostHog.
   * - `'opt-out'`: passed as `opt_out_capturing_by_default: true` to `posthog.init`, so capturing is suppressed from the first event.
   * - `'opt-in'`: applied after `posthog.init` via `posthog.opt_in_capturing()` on the returned instance.
   * @see https://posthog.com/docs/privacy/opting-out
   */
  defaultConsent: optional(union([literal('opt-in'), literal('opt-out')])),
})
