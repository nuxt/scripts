import { minLength, object, pipe, string } from 'valibot'

export const AhrefsAnalyticsOptions = object({
  /**
   * Your Ahrefs Web Analytics project key. Set as the `data-key` attribute
   * on the loaded `analytics.js` script tag.
   * @see https://ahrefs.com/web-analytics
   */
  key: pipe(string(), minLength(1)),
})
