import { boolean, object, optional, string } from 'valibot'

export const PulseAnalyticsOptions = object({
  /**
   * The site domain as registered in Pulse.
   * @see https://docs.ciphera.net/pulse/script-installation
   */
  domain: string(),
  /**
   * The API origin the tracker posts events to. Only needed for a self-hosted
   * or reverse-proxied Pulse API.
   * @default 'https://pulse-api.ciphera.net'
   */
  apiUrl: optional(string()),
  /**
   * Record scroll depth.
   * @default true
   */
  trackScroll: optional(boolean()),
  /**
   * Record outbound link clicks as `outbound_link` events.
   * @default true
   */
  trackOutbound: optional(boolean()),
  /**
   * Record file download clicks as `file_download` events.
   * @default true
   */
  trackDownloads: optional(boolean()),
})
