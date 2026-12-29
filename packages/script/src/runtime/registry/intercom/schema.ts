import { literal, number, object, optional, string, union } from 'valibot'

export const IntercomOptions = object({
  /**
   * Your Intercom app ID.
   * @see https://developers.intercom.com/installing-intercom/docs/javascript-api-attributes-objects
   */
  app_id: string(),
  /**
   * The regional API base URL. Choose based on your Intercom data hosting region.
   */
  api_base: optional(union([literal('https://api-iam.intercom.io'), literal('https://api-iam.eu.intercom.io'), literal('https://api-iam.au.intercom.io')])),
  /**
   * The name of the logged-in user.
   */
  name: optional(string()),
  /**
   * The email address of the logged-in user.
   */
  email: optional(string()),
  /**
   * A unique identifier for the logged-in user.
   */
  user_id: optional(string()),
  /**
   * The horizontal alignment of the Intercom messenger launcher.
   * @default 'right'
   */
  alignment: optional(union([literal('left'), literal('right')])),
  /**
   * The horizontal padding (in px) of the messenger launcher from the edge of the page.
   * @default 20
   */
  horizontal_padding: optional(number()),
  /**
   * The vertical padding (in px) of the messenger launcher from the bottom of the page.
   * @default 20
   */
  vertical_padding: optional(number()),
})
