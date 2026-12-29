import { boolean, number, object, optional, string } from 'valibot'

/**
 * @see https://www.databuddy.cc/docs/sdk
 */
export const DatabuddyAnalyticsOptions = object({
  /**
   * Your Databuddy client ID.
   */
  clientId: string(),

  /**
   * Custom script URL for the Databuddy SDK.
   * @default 'https://cdn.databuddy.cc/databuddy.js'
   */
  scriptUrl: optional(string()),
  /**
   * Custom API URL for sending analytics data.
   * @default 'https://basket.databuddy.cc'
   */
  apiUrl: optional(string()),
  /**
   * Disable all tracking when set to `true`.
   */
  disabled: optional(boolean()),

  /**
   * Track screen/page views automatically.
   * @default true
   * @see https://www.databuddy.cc/docs/sdk#track-screen-views
   */
  trackScreenViews: optional(boolean()),
  /**
   * Track page performance metrics.
   * @default true
   * @see https://www.databuddy.cc/docs/sdk#track-performance
   */
  trackPerformance: optional(boolean()),
  /**
   * Track user sessions.
   * @default true
   * @see https://www.databuddy.cc/docs/sdk#track-sessions
   */
  trackSessions: optional(boolean()),

  /**
   * Track Web Vitals (LCP, FID, CLS, etc.).
   */
  trackWebVitals: optional(boolean()),
  /**
   * Track JavaScript errors.
   */
  trackErrors: optional(boolean()),
  /**
   * Track outgoing link clicks.
   */
  trackOutgoingLinks: optional(boolean()),
  /**
   * Track scroll depth.
   */
  trackScrollDepth: optional(boolean()),
  /**
   * Track user engagement time.
   */
  trackEngagement: optional(boolean()),
  /**
   * Track user interactions (clicks, form submissions, etc.).
   */
  trackInteractions: optional(boolean()),
  /**
   * Track element attributes for detailed interaction context.
   */
  trackAttributes: optional(boolean()),
  /**
   * Track hash changes in the URL.
   */
  trackHashChanges: optional(boolean()),
  /**
   * Track exit intent behavior.
   */
  trackExitIntent: optional(boolean()),
  /**
   * Track bounce rate metrics.
   */
  trackBounceRate: optional(boolean()),

  /**
   * Enable event batching for better performance.
   */
  enableBatching: optional(boolean()),
  /**
   * Maximum number of events per batch.
   */
  batchSize: optional(number()),
  /**
   * Timeout (in ms) before flushing a batch.
   */
  batchTimeout: optional(number()),
  /**
   * Enable automatic retries for failed requests.
   */
  enableRetries: optional(boolean()),
  /**
   * Maximum number of retry attempts.
   */
  maxRetries: optional(number()),
  /**
   * Initial delay (in ms) before the first retry.
   */
  initialRetryDelay: optional(number()),
  /**
   * Sampling rate (0 to 1). Set to `0.5` to track ~50% of sessions.
   */
  samplingRate: optional(number()),

  /**
   * Custom SDK identifier.
   */
  sdk: optional(string()),
  /**
   * Custom SDK version string.
   */
  sdkVersion: optional(string()),

  /**
   * Enable observability/monitoring features.
   */
  enableObservability: optional(boolean()),
  /**
   * The service name for observability reporting.
   */
  observabilityService: optional(string()),
  /**
   * The environment name for observability (e.g., `'production'`, `'staging'`).
   */
  observabilityEnvironment: optional(string()),
  /**
   * The version string for observability reporting.
   */
  observabilityVersion: optional(string()),
  /**
   * Enable console logging for debugging.
   */
  enableLogging: optional(boolean()),
  /**
   * Enable request tracing.
   */
  enableTracing: optional(boolean()),
  /**
   * Enable error tracking via observability.
   */
  enableErrorTracking: optional(boolean()),
})
