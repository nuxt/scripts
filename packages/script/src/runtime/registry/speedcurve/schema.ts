import { boolean, function_, literal, maxValue, minLength, minValue, number, object, optional, pipe, string, union } from 'valibot'

export const SpeedCurveOptions = object({
  // -- Composable-only options (consumed by useScriptSpeedCurve, not forwarded to LUX) --
  /**
   * Your SpeedCurve customer ID.
   * @see https://support.speedcurve.com/docs/add-rum-to-your-site
   */
  id: pipe(string(), minLength(1)),
  /**
   * Enable SPA (single-page application) mode.
   * When true, lux.js tracks soft navigations instead of full page loads.
   * @see https://support.speedcurve.com/docs/single-page-applications
   */
  spaMode: optional(boolean()),
  /**
   * Automatically wire Vue Router hooks for SPA tracking when spaMode is true.
   * Set to false to instrument navigations manually.
   * @default true (when spaMode is true)
   */
  autoTrackSpaNavigations: optional(boolean()),

  // -- LUX UserConfig passthrough (forwarded onto window.LUX before lux.js loads) --
  // Property names match upstream LUX UserConfig casing exactly. Keep this list in
  // sync with the LUX_USER_CONFIG_KEYS filter in speedcurve.ts.
  /**
   * Page label shown in the SpeedCurve dashboard.
   * Accepts a static string, a function `(to) => string | false` for per-navigation labels,
   * or `false` to disable labeling entirely. A callback returning `false` skips updating
   * the label for that navigation.
   * @default String(to.name ?? to.path)
   */
  label: optional(union([string(), function_(), literal(false)])),
  /**
   * Sampling rate (0–100). Percentage of sessions that send beacons.
   * Upstream spelling is lowercase — matches LUX UserConfig.
   */
  samplerate: optional(pipe(number(), minValue(0), maxValue(100))),
  /**
   * Send the beacon when the page is hidden (pagehide event).
   * @default true
   */
  sendBeaconOnPageHidden: optional(boolean()),
  /**
   * Track JavaScript errors.
   * @default true
   */
  trackErrors: optional(boolean()),
  /**
   * Maximum number of errors to track per page view.
   * @default 5
   */
  maxErrors: optional(number()),
  /**
   * Minimum time (ms) before a beacon can be sent.
   */
  minMeasureTime: optional(number()),
  /**
   * Maximum time (ms) after which the beacon is sent regardless of load state.
   * @default 60000
   */
  maxMeasureTime: optional(number()),
  /**
   * Start a new beacon when the page becomes visible after being hidden.
   */
  newBeaconOnPageShow: optional(boolean()),
  /**
   * Track pages loaded in background tabs.
   * @default false
   */
  trackHiddenPages: optional(boolean()),
  /**
   * Cookie domain for cross-subdomain session tracking.
   */
  cookieDomain: optional(string()),
})
