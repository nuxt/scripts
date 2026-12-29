import { number, object, optional, string } from 'valibot'

export const GravatarOptions = object({
  /**
   * Cache duration for proxied avatar images in seconds.
   * @default 3600
   */
  cacheMaxAge: optional(number()),
  /**
   * Default image to show when no Gravatar exists.
   * @see https://docs.gravatar.com/general/images/#default-image
   * @default 'mp'
   */
  default: optional(string()),
  /**
   * Avatar size in pixels (1-2048).
   * @default 80
   */
  size: optional(number()),
  /**
   * Content rating filter.
   * @default 'g'
   */
  rating: optional(string()),
})
