import { number, object, optional } from 'valibot'

export const HotjarOptions = object({
  /**
   * Your Hotjar Site ID.
   * @see https://help.hotjar.com/hc/en-us/articles/115012039247-Hotjar-Tracking-Code
   */
  id: number(),
  /**
   * The Hotjar snippet version.
   * @default 6
   */
  sv: optional(number()),
})
