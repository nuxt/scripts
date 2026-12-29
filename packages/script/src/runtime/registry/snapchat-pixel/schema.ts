import { boolean, object, optional, string } from 'valibot'

export const InitObjectPropertiesSchema = object({
  /**
   * The user's email address (for matching).
   */
  user_email: optional(string()),
  /**
   * The user's IP address.
   */
  ip_address: optional(string()),
  /**
   * The user's phone number (for matching).
   */
  user_phone_number: optional(string()),
  /**
   * SHA-256 hashed email address.
   */
  user_hashed_email: optional(string()),
  /**
   * SHA-256 hashed phone number.
   */
  user_hashed_phone_number: optional(string()),
  /**
   * The user's first name.
   */
  firstname: optional(string()),
  /**
   * The user's last name.
   */
  lastname: optional(string()),
  /**
   * The user's city.
   */
  geo_city: optional(string()),
  /**
   * The user's region/state.
   */
  geo_region: optional(string()),
  /**
   * The user's postal/zip code.
   */
  geo_postal_code: optional(string()),
  /**
   * The user's country code.
   */
  geo_country: optional(string()),
  /**
   * The user's age.
   */
  age: optional(string()),
})

export const SnapTrPixelOptions = object({
  /**
   * Your Snapchat Pixel ID.
   * @see https://businesshelp.snapchat.com/s/article/pixel-website-install
   */
  id: string(),
  /**
   * Whether to automatically track a `PAGE_VIEW` event on initialization.
   */
  trackPageView: optional(boolean()),
  ...(InitObjectPropertiesSchema?.entries || {}),
})
