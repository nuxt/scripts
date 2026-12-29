---
title: Crisp
description: Add a lazy-loaded Crisp chat launcher to your Nuxt app.
links:
  - label: useScriptCrisp
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/crisp/index.ts
    size: xs
  - label: "<ScriptCrisp>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptCrisp.vue
    size: xs
---

[Crisp](https://crisp.chat/) combines live chat, email, and other customer-messaging channels.

Use [`useScriptCrisp()`{lang="ts"}](#usescriptcrisp){lang="ts"} for direct SDK calls, or [`<ScriptCrisp>`{lang="html"}](#scriptcrisp){lang="html"} for a custom chat launcher.

::script-stats
::

::script-docs
::

## [`<ScriptCrisp>`{lang="html"}](/scripts/crisp){lang="html"}

The headless facade holds back the Crisp SDK until its [element trigger](/docs/guides/script-triggers#element-event-triggers) fires. It listens for `click` by default.

### Demo

::code-group

:crisp-demo{label="Output"}

<<< examples/chat.vue [Input]

::

### Component API

See the [Facade Component API](/docs/guides/facade-components#facade-components-api) for full props, events, and slots.

#### With environment variables

You can configure the Crisp website ID with an environment variable.

```ts [nuxt.config.ts]
export default defineNuxtConfig({
  scripts: {
    registry: {
      crisp: { trigger: 'onNuxtReady' },
    }
  },
  // Public runtime config receives the environment variable.
  runtimeConfig: {
    public: {
      scripts: {
        crisp: {
          id: '', // NUXT_PUBLIC_SCRIPTS_CRISP_ID
        },
      },
    },
  },
})
```

```text [.env]
NUXT_PUBLIC_SCRIPTS_CRISP_ID=<YOUR_ID>
```

### Events

The [`<ScriptCrisp>`{lang="html"}](/scripts/crisp){lang="html"} component emits `ready` after it mounts the chatbox and `error` if the script fails to load.

::callout{color="amber"}
The current template checks `status === 'loading' || !isReady` before its `error` branch, so the named `#error` slot is unreachable. Listen for `@error` and render fallback UI outside the component until that ordering bug is fixed.
::

```ts
const emits = defineEmits<{
  ready: [crisp: ReturnType<typeof useScriptCrisp>]
  error: []
}>()
```

```vue
<script setup lang="ts">
function onReady(crisp) {
  console.log('Crisp is ready', crisp)
}
</script>

<template>
  <ScriptCrisp id="YOUR_ID" @ready="onReady" />
</template>
```

### Slots

**awaitingLoad**

This slot displays content while Crisp waits for its configured trigger.

```vue
<template>
  <ScriptCrisp id="YOUR_ID">
    <template #awaitingLoad>
      <div style="width: 54px; height: 54px; border-radius: 54px; cursor: pointer; background-color: #1972F5;">
        chat!
      </div>
    </template>
  </ScriptCrisp>
</template>
```

**loading**

This slot displays content while Crisp is loading.

`ScriptLoadingIndicator` provides the module's standard accessible loading state.

```vue
<template>
  <ScriptCrisp id="YOUR_ID">
    <template #loading>
      <div class="bg-blue-500 text-white p-5">
        Loading...
      </div>
    </template>
  </ScriptCrisp>
</template>
```

## [`useScriptCrisp()`{lang="ts"}](/scripts/crisp){lang="ts"}

Use [`useScriptCrisp()`{lang="ts"}](/scripts/crisp){lang="ts"} when you need to call Crisp without the launcher component.

```ts
export function useScriptCrisp<T extends CrispApi>(_options?: CrispInput) {}
```

See [Registry Scripts](/docs/guides/registry-scripts) for trigger and loading options, and the [Crisp API documentation](https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/dollar-crisp/) for available commands.

::script-types
::

## Example

Call Crisp through the proxy:

<<< examples/open-chat.vue
