---
title: Bluesky Embed
description: Server-rendered Bluesky embeds without browser requests to Bluesky.
links:
  - label: ScriptBlueskyEmbed
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptBlueskyEmbed.vue
    size: xs
---

[Bluesky](https://bsky.app) is a decentralized social media platform built on the [AT Protocol](https://atproto.com/).

[`<ScriptBlueskyEmbed>`{lang="html"}](/scripts/bluesky-embed){lang="html"} fetches post data through your Nuxt server and exposes scoped slots, so the markup and styling stay in your app. The upstream request uses Bluesky's [`getPostThread`](https://docs.bsky.app/docs/tutorials/viewing-threads) API.

::script-stats
::

::script-docs{embed}
::

Enabling the integration registers `/_scripts/embed/bluesky` for post data and `/_scripts/embed/bluesky-image` for images.

## [`<ScriptBlueskyEmbed>`{lang="html"}](/scripts/bluesky-embed){lang="html"}

The post endpoint caches thread responses for 10 minutes and handle-to-DID lookups for 24 hours. It rewrites avatars, post images, and external-card thumbnails through the image endpoint. The component also turns rich-text facets into links for the `richText` slot prop.

`richText` is escaped HTML. A link facet's URI becomes a link only when it uses `http:` or `https:`, so the component never links a URI such as `javascript:`. A facet with a rejected URI renders as plain text, unless another feature in that facet, such as a mention or tag, supplies a safe link.

::callout{color="amber"}
The image proxy validates the initial hostname but currently follows redirects without validating each destination. Do not treat that allowlist as a complete SSRF boundary until redirect targets are checked too.
::

### Demo

::code-group

:bluesky-embed-demo{label="Output"}

<<< examples/post.vue [Basic Usage]

<<< examples/card.vue [Bluesky Card (Tailwind)]

```vue [Minimal]
<template>
  <ScriptBlueskyEmbed post-url="https://bsky.app/profile/bsky.app/post/3mgnwwvj3u22a">
    <template #default="{ displayName, handle, text, datetime, likesFormatted }">
      <div class="border rounded-lg p-4 max-w-md">
        <p class="font-bold">
          {{ displayName }} (@{{ handle }})
        </p>
        <p>{{ text }}</p>
        <p class="text-gray-500 text-sm">
          {{ datetime }} · {{ likesFormatted }} likes
        </p>
      </div>
    </template>
  </ScriptBlueskyEmbed>
</template>
```

::

### Slot Props

The default slot receives the following props:

```ts
interface SlotProps {
  // Raw data
  post: BlueskyEmbedPostData
  // Author info
  displayName: string
  handle: string
  avatar: string // Proxied URL
  isVerified: boolean
  // Post content
  text: string // Plain text
  richText: string // HTML with links, mentions, and hashtags
  langs?: string[] // Language codes
  // Formatted values
  datetime: string // "12:47 PM · Feb 5, 2024"
  createdAt: Date
  likes: number
  likesFormatted: string // "1.2K"
  reposts: number
  repostsFormatted: string // "234"
  replies: number
  repliesFormatted: string // "42"
  quotes: number
  quotesFormatted: string // "12"
  // Media
  images?: Array<{
    thumb: string // Proxied thumbnail URL
    fullsize: string // Proxied full-size URL
    alt: string
    aspectRatio?: { width: number, height: number }
  }>
  externalEmbed?: {
    uri: string
    title: string
    description: string
    thumb?: string // Proxied URL
  }
  // Links
  postUrl: string
  authorUrl: string
  // Helpers
  proxyImage: (url: string) => string
}
```

### Named Slots

| Slot | Description |
|------|-------------|
| `default` | Main content with slot props |
| `loading` | Shown while fetching post data |
| `error` | Shown if post fetch fails, receives `{ error }` |

## Data flow

No Bluesky JavaScript runs in the page. Post JSON and images reach the browser from your origin, so Bluesky does not receive the visitor's IP address for those requests. Links in your rendering still open Bluesky when clicked.

## Author Opt-Out

The endpoint rejects posts or authors carrying Bluesky's [`!no-unauthenticated` label](https://docs.bsky.app/docs/advanced-guides/moderation#global-label-values) with a 403 response, and the component shows the error slot. The label means the content should be unavailable to logged-out users in clients that honor it; it is broader than an embed-only preference.

::script-types
::
