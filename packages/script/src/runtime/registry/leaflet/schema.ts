import { boolean, object, optional } from 'valibot'

export const LeafletOptions = object({
  /**
   * Inject the Leaflet 1.9.4 styles and default marker images when the script
   * begins loading. Disable this when supplying your own Leaflet stylesheet.
   * @default true
   */
  injectStyles: optional(boolean()),
})
