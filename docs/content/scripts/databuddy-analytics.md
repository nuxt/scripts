---
title: Databuddy Analytics
description: Load Databuddy's browser tracker and configure what it records.
links:
  - label: Source
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/databuddy-analytics.ts
    size: xs
---

[Databuddy](https://www.databuddy.cc/docs/getting-started) provides privacy-first web analytics, error tracking and Web Vitals through a browser tracker.

::script-stats
::

::script-docs
::

## What it records

The tracker always records page views, sessions, time on page and scroll depth. Interaction counts follow `trackInteractions`, which defaults to `true`. Turn on the rest with options:

```ts
useScriptDatabuddyAnalytics({
  clientId: 'YOUR_CLIENT_ID',
  trackWebVitals: true,
  trackErrors: true,
  trackOutgoingLinks: true,
  skipPaths: ['/admin/**'],
  maskPaths: ['/users/*'],
})
```

Nuxt Scripts renders every option as a `data-*` attribute on the script tag and also sets it on `window.databuddyConfig`, so a bundled copy of the tracker reads the same settings.

Older options such as `trackScreenViews`, `trackPerformance`, `trackSessions`, `trackScrollDepth` and the `observability*` settings are deprecated because the tracker no longer reads them. Nuxt Scripts accepts them so existing configs keep compiling, but it does not pass them on.

## Custom events

```ts
const { proxy } = useScriptDatabuddyAnalytics({ clientId: 'YOUR_CLIENT_ID' })

proxy.track('signup', { plan: 'pro' })
```

## CDN or self-hosted

By default, the registry loads the [browser tracker](https://www.databuddy.cc/docs/sdk/vanilla-js) from `https://cdn.databuddy.cc/databuddy.js`. If you host the script yourself, pass `scriptUrl` to override the `src`.

```ts
useScriptDatabuddyAnalytics({
  scriptUrl: 'https://my-host/databuddy.js',
  clientId: 'YOUR_CLIENT_ID',
})
```

::script-types
::
