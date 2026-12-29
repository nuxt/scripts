import { array, boolean, number, object, optional, string, union } from 'valibot'

export const RybbitAnalyticsOptions = object({
  /**
   * Your Rybbit site ID.
   * @see https://rybbit.io/docs
   */
  siteId: union([string(), number()]),
  /**
   * Automatically track page views.
   * @default true
   */
  autoTrackPageview: optional(boolean()),
  /**
   * Enable SPA (single-page app) route tracking.
   * @default true
   */
  trackSpa: optional(boolean()),
  /**
   * Include query parameters in tracked URLs.
   */
  trackQuery: optional(boolean()),
  /**
   * Track outbound link clicks.
   */
  trackOutbound: optional(boolean()),
  /**
   * Track JavaScript errors.
   */
  trackErrors: optional(boolean()),
  /**
   * Enable session replay recording.
   */
  sessionReplay: optional(boolean()),
  /**
   * Enable Web Vitals tracking (LCP, FID, CLS, etc.).
   */
  webVitals: optional(boolean()),
  /**
   * URL patterns to skip from tracking (glob syntax).
   */
  skipPatterns: optional(array(string())),
  /**
   * URL patterns to mask in tracked data (glob syntax).
   */
  maskPatterns: optional(array(string())),
  /**
   * Debounce interval (in ms) for page view tracking.
   */
  debounce: optional(number()),
  /**
   * API key for authenticated tracking.
   */
  apiKey: optional(string()),
  /**
   * Override the analytics host URL. When first-party mode is enabled, this is
   * auto-injected to route through the proxy. The SDK derives its API endpoint
   * from the script src, so this changes the script src to `${analyticsHost}/script.js`.
   */
  analyticsHost: optional(string()),
})
