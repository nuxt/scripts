import { array, literal, object, optional, string, union } from 'valibot'

export const GoogleMapsOptions = object({
  /**
   * Your Google Maps API key.
   */
  apiKey: string(),
  /**
   * The Google Maps libraries to load.
   * @default ['places']
   * @see https://developers.google.com/maps/documentation/javascript/libraries
   */
  libraries: optional(array(string())),
  /**
   * The language code for the map UI and geocoding results.
   * @see https://developers.google.com/maps/faq#languagesupport
   */
  language: optional(string()),
  /**
   * The region code to bias geocoding results.
   * @see https://developers.google.com/maps/documentation/javascript/localization#Region
   */
  region: optional(string()),
  /**
   * The Google Maps JS API version to load.
   * @default 'weekly'
   * @see https://developers.google.com/maps/documentation/javascript/versions
   */
  v: optional(union([literal('weekly'), literal('quarterly'), literal('beta'), literal('alpha'), string()])),
})
