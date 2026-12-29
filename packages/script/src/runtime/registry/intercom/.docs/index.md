---
title: Intercom
description: Load Intercom through a typed command queue or a click-triggered custom launcher.
links:
  - label: Source
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/intercom/index.ts
    size: xs
  - label: "<ScriptIntercom>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptIntercom.vue
    size: xs
---

[Intercom](https://www.intercom.com/) provides an in-app messenger for customer conversations.

Use [`useScriptIntercom()`{lang="ts"}](#usescriptintercom){lang="ts"} for direct API calls, or [`<ScriptIntercom>`{lang="html"}](#scriptintercom){lang="html"} for a custom messenger launcher.

::script-stats
::

::script-docs
::

## [`<ScriptIntercom>`{lang="html"}](/scripts/intercom){lang="html"}

The headless facade holds back Intercom until its [element trigger](/docs/guides/script-triggers#element-event-triggers) fires. It listens for `click` by default.

### Demo

::code-group

:intercom-demo{label="Output"}

<<< examples/chat.vue [Input]

::

### Component API

See the [Facade Component API](/docs/guides/facade-components#facade-components-api) for full props, events, and slots.

#### With environment variables

After you enable the registry entry, the module creates its public runtime-config fields. Set the app ID without adding a separate `runtimeConfig` block:

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  scripts: {
    registry: {
      intercom: { trigger: 'onNuxtReady' },
    }
  },
})
```

```text [.env]
NUXT_PUBLIC_SCRIPTS_INTERCOM_APP_ID=<YOUR_APP_ID>
```

### Events

The [`<ScriptIntercom>`{lang="html"}](/scripts/intercom){lang="html"} component emits `ready` after it mounts the messenger and `error` if the script fails to load.

```ts
const emits = defineEmits<{
  ready: [intercom: ReturnType<typeof useScriptIntercom>]
  error: []
}>()
```

```vue
<script setup lang="ts">
function onReady(intercom) {
  console.log('Intercom is ready', intercom)
}
</script>

<template>
  <ScriptIntercom app-id="YOUR_APP_ID" @ready="onReady" />
</template>
```

### Intercom API

The component exposes its `intercom` instance, which is the return value of `useScriptIntercom()`{lang="ts"}. Call the [Intercom JavaScript API](https://developers.intercom.com/installing-intercom/web/methods) through its proxy:

```vue
<script setup lang="ts">
const intercomEl = ref()

function showMessenger() {
  intercomEl.value?.intercom.proxy.Intercom('show')
}
</script>

<template>
  <ScriptIntercom ref="intercomEl" app-id="YOUR_APP_ID" trigger="immediate" />
  <button @click="showMessenger">
    Open chat
  </button>
</template>
```

### Slots

Use the slots to build the launcher and its loading states.

**default**

The default slot displays content while the facade is visible.

**awaitingLoad**

This slot displays content while Intercom waits for its configured trigger.

```vue
<template>
  <ScriptIntercom app-id="YOUR_APP_ID">
    <template #awaitingLoad>
      <div style="width: 54px; height: 54px; border-radius: 54px; cursor: pointer; background-color: #1972F5;">
        chat!
      </div>
    </template>
  </ScriptIntercom>
</template>
```

**loading**

This slot displays content while Intercom is loading.

`ScriptLoadingIndicator` supplies a visible state and status label:

```vue
<template>
  <ScriptIntercom app-id="YOUR_APP_ID">
    <template #loading>
      <div class="bg-blue-500 text-white p-5">
        Loading...
      </div>
    </template>
  </ScriptIntercom>
</template>
```

The component declares an `error` slot, but its loading branch currently wins whenever `isReady` is false, including after a load failure. Use the emitted `error` event to render a fallback outside the component until that branch order is fixed.


## [`useScriptIntercom()`{lang="ts"}](/scripts/intercom){lang="ts"}

Use [`useScriptIntercom()`{lang="ts"}](/scripts/intercom){lang="ts"} when you need the command queue without the launcher component.

```ts
const { proxy } = useScriptIntercom({
  app_id: 'YOUR_APP_ID'
})

// examples
proxy.Intercom('show')
proxy.Intercom('update', { name: 'John Doe' })
```

When an identified user signs out, call `shutdown` before another person uses the same browser. Intercom recommends this to clear the prior user's Messenger session:

```ts
proxy.Intercom('shutdown')
```

See [Registry Scripts](/docs/guides/registry-scripts) for trigger and loading options.

::script-types
::

## Example

Open Intercom from a button:

::code-group

<<< examples/IntercomButton.vue [IntercomButton.vue]


::
