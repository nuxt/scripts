import { object, string } from 'valibot'

export const RedditPixelOptions = object({
  /**
   * Your Reddit Pixel advertiser ID.
   * @see https://reddithelp.com/en/categories/advertising/managing-ads/installing-reddit-pixel
   */
  id: string(),
})
