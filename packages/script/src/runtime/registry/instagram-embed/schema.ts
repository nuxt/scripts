import { boolean, object, optional, string } from 'valibot'

export const InstagramEmbedOptions = object({
  /**
   * The Instagram post URL to embed.
   * @example 'https://www.instagram.com/p/C_XXXXXXXXX/'
   * @see https://developers.facebook.com/docs/instagram/oembed/
   */
  postUrl: string(),
  /**
   * Whether to include captions in the embed.
   * @default true
   */
  captions: optional(boolean()),
  /**
   * Custom API endpoint for fetching embed HTML.
   * @default '/_scripts/embed/instagram'
   */
  apiEndpoint: optional(string()),
})
