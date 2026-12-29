import { boolean, object, optional, string } from 'valibot'

export const MapLibreOptions = object({
  /**
   * Inject the MapLibre stylesheet when the script begins loading. Disable
   * this when supplying the stylesheet through Nuxt.
   * @default true
   */
  injectStyles: optional(boolean()),
  /**
   * Stylesheet URL used when `injectStyles` is enabled. Defaults to the
   * stylesheet shipped in the `maplibre-gl` package.
   */
  stylesheetUrl: optional(string()),
  /**
   * Worker URL passed to `maplibregl.setWorkerUrl()`. Set this when serving
   * the MapLibre worker from your own origin.
   */
  workerUrl: optional(string()),
})
