---
title: Notra Analytics
description: Load Notra's cookieless web analytics tracker, pinned to one build with Subresource Integrity.
links:
  - label: Source
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/notra-analytics.ts
    size: xs
---

[Notra](https://www.usenotra.com/) is cookieless web analytics that also shows which AI assistants and search engines send people to your site. Its tracker, `notra.js`, sets no cookies and stores nothing in the browser. The [script tag reference](https://www.usenotra.com/docs/analytics/tracker-reference#browser-script-notra-js) lists every attribute it reads.

::script-stats
::

::script-docs
::

## Pinned build and Subresource Integrity

The composable loads one exact build, such as `notra.e3f3063df4fc.js`, with its `integrity` hash and `crossorigin="anonymous"`. The browser refuses to run the file if a single byte differs, so nobody can change the script on your pages without a new Nuxt Scripts release. Notra serves every pinned build unchanged, so your pages keep working after Notra ships a new tracker, and updating `@nuxt/scripts` moves you to the newest build.

Set `scriptUrl` to load something else, such as the auto-updating `https://static.usenotra.com/notra.js`. Nuxt Scripts then drops the `integrity` hash, because that file changes with every release.

## Bundling and proxying are not supported

Notra counts visitors by hashing each visitor's IP address and user agent with a salt that rotates daily. If your Nuxt server relayed the beacons, Notra would see the server's IP and merge everyone into one visitor. The tracker therefore loads from `static.usenotra.com` and posts to `ingest.usenotra.com` directly.

## Tracked domains

Notra only accepts page views from the hostnames listed under **Tracked domains** in Notra's GEO settings, so add every domain that serves your Nuxt app, such as `www.example.com` and `docs.example.com`. The tracker skips `localhost` and `127.0.0.1`, so test on a preview or production domain.

## Hash routing

Pass `hash: true` if your app uses hash routes like `/#/pricing`. Notra then counts each hash change as a page view and stores `#/route` fragments as pages, but it never stores other fragments.

```ts
useScriptNotraAnalytics({
  webKey: 'nwk.YOUR_WEB_KEY',
  hash: true,
})
```

## Error reporting

Pass `errors: true` to load `notra.plus.js`, the same tracker with JavaScript error reporting added. It is pinned with its own `integrity` hash.

## Page views in Nuxt

The tracker counts client-side navigation without extra setup, and it records web vitals (LCP, FCP, TTFB, CLS and INP), scroll depth and outbound link clicks on its own. It has no JavaScript API, so there is nothing to call from `proxy` or `onLoaded`.

::script-types
::

## Example

```vue [app.vue]
<script setup lang="ts">
useScriptNotraAnalytics({
  webKey: 'nwk.YOUR_WEB_KEY',
})
</script>
```

Or register it globally in `nuxt.config.ts`:

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  scripts: {
    registry: {
      notraAnalytics: { webKey: 'nwk.YOUR_WEB_KEY' },
    },
  },
})
```
