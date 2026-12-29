---
title: PayPal
description: Load PayPal's JavaScript SDK v6 and create checkout or messaging sessions from Vue components.
links:
  - label: useScriptPayPal
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/paypal/index.ts
    size: xs
  - label: "<ScriptPayPalButtons>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptPayPalButtons.vue
    size: xs
  - label: "<ScriptPayPalMessages>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptPayPalMessages.vue
    size: xs
---

[PayPal](https://www.paypal.com) provides online checkout and payment APIs.

Nuxt Scripts integrates the [PayPal JavaScript SDK v6](https://developer.paypal.com/sdk/js/reference) through:

- `useScriptPayPal` composable, which loads `https://www.paypal.com/web-sdk/v6/core`.
- `ScriptPayPalButtons` component that initializes the PayPal SDK v6 instance and exposes it via a scoped slot.
- `ScriptPayPalMessages` component for creating a `paypal-messages` session.

::script-stats
::

::script-docs
::

::callout{type="warning"}
The `trigger` prop on `ScriptPayPalButtons` and `ScriptPayPalMessages` currently has no effect on SDK loading or facade state. Configure `scripts.registry.paypal.trigger` when you need to defer the SDK itself.
::

The composable uses PayPal's sandbox endpoint in development and the live endpoint in production unless you set `sandbox` explicitly.

## Types

Install `@paypal/paypal-js` for full TypeScript support.

```bash
pnpm add -D @paypal/paypal-js
```

Nuxt Scripts requires `@paypal/paypal-js` v11 or later. The v6 SDK types are available from `@paypal/paypal-js/sdk-v6`.

### Demo

::code-group

:pay-pal-demo{label="Output"}

<<< examples/checkout.vue [Input]

::

#### With environment variables

Configure the client ID with an environment variable:

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  scripts: {
    registry: {
      paypal: { trigger: 'onNuxtReady' },
    }
  },
})
```

The module automatically registers PayPal's public `clientId` runtime-config field, so you can omit a manual `runtimeConfig` block.

```text [.env]
NUXT_PUBLIC_SCRIPTS_PAYPAL_CLIENT_ID=<YOUR_CLIENT_ID>
```

The `ScriptPayPalButtons` and `ScriptPayPalMessages` components use this runtime-config value when you omit the `client-id` prop.

### Composable

```ts
export function useScriptPayPal<T extends PayPalApi>(_options?: PayPalInput) {}
```

For triggers, proxying, and other script options, see [Registry Scripts](/docs/guides/registry-scripts).

::script-types
::
