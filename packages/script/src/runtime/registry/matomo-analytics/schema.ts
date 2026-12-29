import { boolean, literal, number, object, optional, string, union } from 'valibot'

export const MatomoAnalyticsOptions = object({
  /**
   * The URL of your self-hosted Matomo instance.
   * Either `matomoUrl` or `cloudId` is required.
   * @example 'https://matomo.example.com'
   * @see https://developer.matomo.org/guides/tracking-javascript-guide
   */
  matomoUrl: optional(string()),
  /**
   * Your Matomo site ID.
   * @default '1'
   */
  siteId: optional(union([string(), number()])),
  /**
   * Your Matomo Cloud ID (the subdomain portion of your `*.matomo.cloud` URL).
   * Either `matomoUrl` or `cloudId` is required.
   * @example 'mysite.matomo.cloud'
   */
  cloudId: optional(string()),
  /**
   * A custom tracker URL. Overrides the default tracker endpoint derived from `matomoUrl` or `cloudId`.
   */
  trackerUrl: optional(string()),
  /**
   * Enable download and outlink tracking.
   */
  enableLinkTracking: optional(boolean()),
  /**
   * Disable all tracking cookies for cookieless analytics.
   */
  disableCookies: optional(boolean()),
  /**
   * Automatically track page views on route change.
   * @default true
   */
  watch: optional(boolean()),
  /**
   * Default tracking-consent state applied BEFORE the tracker is initialised.
   * - `'required'` — call `requireConsent` without granting (user must opt in later).
   * - `'given'` — call `requireConsent` then `setConsentGiven`.
   * - `'not-required'` — no consent gating (default Matomo behaviour).
   * @see https://developer.matomo.org/guides/tracking-consent
   */
  defaultConsent: optional(union([literal('required'), literal('given'), literal('not-required')])),
})
