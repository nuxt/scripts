---
title: Clarity
description: Load Microsoft Clarity and manage its session-recording consent state.
seoTitle: Microsoft Clarity Script for Nuxt
seoDescription: Load the Microsoft Clarity tag and its scripts.clarity.ms runtime in a Nuxt app. Record sessions and heatmaps, and set the Clarity cookie consent state.
links:
  - label: Source
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/clarity/index.ts
    size: xs
---

[Microsoft Clarity](https://learn.microsoft.com/en-us/clarity/setup-and-installation/about-clarity) records sessions and generates heatmaps for your site.

::script-stats
::

::script-docs
::

::script-types
::

## Consent mode

The `defaultConsent` option and `consent.set()`{lang="ts"} accept a boolean or a consent object.

- A boolean calls Clarity's [Consent API V1](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v1): `clarity('consent', value)`{lang="ts"}. Microsoft plans to deprecate this API.
- An object calls [Consent API V2](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2): `clarity('consentv2', value)`{lang="ts"}. Use Clarity's case-sensitive keys `ad_Storage` and `analytics_Storage`, each with `'granted'` or `'denied'`.

Use the object form for new integrations:

```vue
<script setup lang="ts">
const { consent } = useScriptClarity({
  id: 'YOUR_PROJECT_ID',
  defaultConsent: { ad_Storage: 'denied', analytics_Storage: 'denied' },
})

function acceptAnalytics() {
  consent.set({ ad_Storage: 'denied', analytics_Storage: 'granted' })
}
</script>
```

To erase Clarity cookies and start a new session, call `consent.set(false)`{lang="ts"}. Clarity sets no cookies until the user grants consent again.

<!-- Generated from packages/script/src/runtime/registry/clarity/.docs/index.md -->
