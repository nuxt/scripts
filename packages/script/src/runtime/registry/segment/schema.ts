import { object, optional, string } from 'valibot'

export const SegmentOptions = object({
  /**
   * Your Segment write key.
   * @see https://segment.com/docs/connections/sources/catalog/libraries/website/javascript/quickstart/
   */
  writeKey: string(),
  /**
   * The global variable name for the analytics instance.
   * @default 'analytics'
   */
  analyticsKey: optional(string()),
})
