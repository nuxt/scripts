---
title: X Embed
description: Server-rendered X posts without direct browser requests to X for post JSON or proxied images.
links:
  - label: ScriptXEmbed
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptXEmbed.vue
    size: xs
---

[X (formerly Twitter)](https://x.com) is a social media platform for sharing posts.

[`<ScriptXEmbed>`{lang="html"}](/scripts/x-embed){lang="html"} fetches post data through your Nuxt server and exposes it through slots. Post JSON and images pass through your origin rather than loading X's widget JavaScript.

::script-stats
::

::script-docs{embed}
::

This registers the required server API routes (`/_scripts/embed/x` and `/_scripts/embed/x-image`) that handle fetching tweet data and proxying images.

## [`<ScriptXEmbed>`{lang="html"}](/scripts/x-embed){lang="html"}

The post endpoint caches syndication responses for 10 minutes and rewrites profile photos, attached photos, entity media, quoted-post images, and video posters through the image endpoint. Video variant URLs remain unchanged, so rendering one in a `<video>`{lang="html"} element makes a direct browser request to X.

::callout{color="amber"}
The image proxy validates the initial hostname but currently follows redirects without validating each destination. Do not treat that allowlist as a complete SSRF boundary until redirect targets are checked too.
::

### Demo

::code-group

:x-embed-demo{label="Output"}

<<< examples/post.vue [Basic Usage]

<<< examples/card.vue [Styled Tweet Card]

::

### Slot Props

The default slot receives the following props:

```ts
interface SlotProps {
  // Raw data
  tweet: XEmbedTweetData
  // User info
  userName: string
  userHandle: string
  userAvatar: string // Proxied URL
  isVerified: boolean | undefined
  // Tweet content
  text: string
  // Formatted values
  datetime: string // "12:47 PM · Feb 5, 2024"
  createdAt: Date
  likes: number
  likesFormatted: string // "1.2K"
  replies: number
  repliesFormatted: string // "234"
  // Media
  photos?: Array<NonNullable<XEmbedTweetData['photos']>[number] & {
    proxiedUrl: string
  }>
  video: {
    poster: string
    posterProxied: string
    variants: Array<{ type: string, src: string }>
  } | null
  // Links
  tweetUrl: string
  userUrl: string
  // Quote tweet
  quotedTweet?: XEmbedTweetData
  // Reply context
  isReply: boolean
  replyToUser?: string
  // Helpers
  proxyImage: (imageUrl: string) => string
}
```

### Named Slots

| Slot | Description |
|------|-------------|
| `default` | Main content with slot props |
| `loading` | Shown while fetching tweet data |
| `error` | Shown if tweet fetch fails, receives `{ error }` |

## Data flow

The implementation follows [Cloudflare Zaraz's server-rendered embed approach](https://blog.cloudflare.com/zaraz-supports-server-side-rendering-of-embeds/). No X JavaScript runs in the page, and X does not receive the visitor's IP address for post JSON or proxied images. Rendered video variants and links to X still contact X directly.

::script-types
::
