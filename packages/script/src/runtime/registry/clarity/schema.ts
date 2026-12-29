import { boolean, minLength, object, optional, pipe, record, string, union } from 'valibot'

export const ClarityOptions = object({
  /**
   * The Clarity token.
   * @see https://learn.microsoft.com/en-us/clarity/setup-clarity
   */
  id: pipe(string(), minLength(10)),
  /**
   * Default consent state applied before Clarity starts.
   * - `boolean` - enable / disable cookies.
   * - `Record<string, string>` - advanced consent vector (see Clarity docs).
   * @see https://learn.microsoft.com/en-us/clarity/setup-and-installation/cookie-consent
   */
  defaultConsent: optional(union([boolean(), record(string(), string())])),
})
