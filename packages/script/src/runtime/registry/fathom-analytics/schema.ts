import { boolean, literal, object, optional, string, union } from 'valibot'

export const FathomAnalyticsOptions = object({
  /**
   * The Fathom Analytics site ID.
   * @see https://usefathom.com/docs/script/script-settings
   */
  site: string(),
  /**
   * The Fathom Analytics tracking mode.
   * @default 'auto'
   */
  spa: optional(union([literal('auto'), literal('history'), literal('hash')])),
  /**
   * Automatically track page views.
   * @default true
   */
  auto: optional(boolean()),
  /**
   * Enable canonical URL tracking.
   * @default true
   */
  canonical: optional(boolean()),
  /**
   * Honor Do Not Track requests.
   * @default false
   */
  honorDnt: optional(boolean()),
})
