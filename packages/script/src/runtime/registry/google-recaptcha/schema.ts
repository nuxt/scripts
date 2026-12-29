import { boolean, object, optional, string } from 'valibot'

export const GoogleRecaptchaOptions = object({
  /**
   * Your reCAPTCHA site key.
   * @see https://developers.google.com/recaptcha/docs/display#render_param
   */
  siteKey: string(),
  /**
   * Use the Enterprise version of reCAPTCHA (enterprise.js instead of api.js).
   * @see https://cloud.google.com/recaptcha-enterprise/docs/introduction
   */
  enterprise: optional(boolean()),
  /**
   * Use recaptcha.net instead of google.com domain. Useful for regions where google.com is blocked.
   */
  recaptchaNet: optional(boolean()),
  /**
   * Language code for the reCAPTCHA widget.
   * @see https://developers.google.com/recaptcha/docs/language
   */
  hl: optional(string()),
})
