---
title: Vimeo Player
description: Show performance-optimized Vimeo videos in your Nuxt app.
seoTitle: Lazy Vimeo Player Embed for Nuxt
seoDescription: Embed Vimeo videos in Nuxt with a lazy placeholder. The Vimeo player loads only when its trigger fires, and a typed composable controls playback.
links:
  - label: useScriptVimeoPlayer
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/vimeo-player/index.ts
    size: xs
  - label: "<ScriptVimeoPlayer>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptVimeoPlayer.vue
    size: xs
---

[Vimeo](https://vimeo.com/) hosts videos and provides a JavaScript player API.

Nuxt Scripts provides a [`useScriptVimeoPlayer()`{lang="ts"}](/scripts/vimeo-player){lang="ts"} composable and a headless [`<ScriptVimeoPlayer>`{lang="html"}](/scripts/vimeo-player){lang="html"} component for interacting with the Vimeo Player.

::script-stats
::

::script-docs
::

## Types

Install `@vimeo/player`, which includes its own types, for full TypeScript support.

```bash
pnpm add -D @vimeo/player
```

## [`<ScriptVimeoPlayer>`{lang="html"}](/scripts/vimeo-player){lang="html"}

[`<ScriptVimeoPlayer>`{lang="html"}](/scripts/vimeo-player){lang="html"} wraps [`useScriptVimeoPlayer()`{lang="ts"}](/scripts/vimeo-player){lang="ts"} with a lazy placeholder and headless player UI.

An [Element Event Trigger](/docs/guides/script-triggers#element-event-triggers) delays the Vimeo player until the configured event fires.

The default event is `mousedown`.

::callout{color="amber"}
The player accepts either `id` or `url`, but the current oEmbed thumbnail request reads only `id`. When you pass only `url`, provide your own `#placeholder` content or also pass the numeric video ID.
::

### Demo

::code-group

:vimeo-demo{label="Output"}

<<< examples/player.vue [Input]

::

#### Eager Loading Placeholder

The Vimeo video placeholder is lazy-loaded by default. For an above-the-fold video, load the image eagerly or replace it through the `#placeholder` slot.

::code-group

```vue [Placeholder Attrs]
<ScriptVimeoPlayer above-the-fold />
```

```vue [Placeholder Slot]
<ScriptVimeoPlayer>
  <template #placeholder="{ placeholder }">
    <img :src="placeholder" alt="Video Placeholder">
  </template>
</ScriptVimeoPlayer>
```

::

### Privacy

The `<ScriptVimeoPlayer>`{lang="html"} component enables Vimeo's Do Not Track (`dnt`) player option by default. With `dnt`, Vimeo sets no new cookies during the viewing session, except the essential security cookies. See Vimeo's [player cookies article](https://help.vimeo.com/hc/en-us/articles/26080940921361) for details.

The player also stops collecting [session data and analytics](https://help.vimeo.com/hc/en-us/articles/12426260232977), so these views do not reach the video owner's stats. To restore the standard Vimeo behaviour, set `dnt` to `false`.

```vue
<ScriptVimeoPlayer :id="331567154" :vimeo-options="{ dnt: false }" />
```

### Component API

See the [Facade Component API](/docs/guides/facade-components#facade-components-api) for full props, events, and slots.

### Events

The component forwards the Vimeo Player SDK events below. See [Player Events](https://developer.vimeo.com/player/sdk/reference#about-player-events) for payload details. A failure while loading the SDK also emits `error`, but without the event and player arguments declared for Vimeo's own `error` event.

```ts
const emits = defineEmits<{
  play: [e: EventMap['play'], player: Player]
  playing: [e: EventMap['playing'], player: Player]
  pause: [e: EventMap['pause'], player: Player]
  ended: [e: EventMap['ended'], player: Player]
  timeupdate: [e: EventMap['timeupdate'], player: Player]
  progress: [e: EventMap['progress'], player: Player]
  seeking: [e: EventMap['seeking'], player: Player]
  seeked: [e: EventMap['seeked'], player: Player]
  texttrackchange: [e: EventMap['texttrackchange'], player: Player]
  chapterchange: [e: EventMap['chapterchange'], player: Player]
  cuechange: [e: EventMap['cuechange'], player: Player]
  cuepoint: [e: EventMap['cuepoint'], player: Player]
  volumechange: [e: EventMap['volumechange'], player: Player]
  playbackratechange: [e: EventMap['playbackratechange'], player: Player]
  bufferstart: [e: EventMap['bufferstart'], player: Player]
  bufferend: [e: EventMap['bufferend'], player: Player]
  error: [e: EventMap['error'], player: Player]
  loaded: [e: EventMap['loaded'], player: Player]
  durationchange: [e: EventMap['durationchange'], player: Player]
  fullscreenchange: [e: EventMap['fullscreenchange'], player: Player]
  qualitychange: [e: EventMap['qualitychange'], player: Player]
  camerachange: [e: EventMap['camerachange'], player: Player]
  resize: [e: EventMap['resize'], player: Player]
  enterpictureinpicture: [e: EventMap['enterpictureinpicture'], player: Player]
  leavepictureinpicture: [e: EventMap['leavepictureinpicture'], player: Player]
}>()
```

### Slots

Use the slots to control the facade around the player.

**default**

Always visible.

```vue
<template>
  <ScriptVimeoPlayer :id="331567154">
    <div class="bg-blue-500 text-white p-5">
      Video by NuxtJS
    </div>
  </ScriptVimeoPlayer>
</template>
```

**awaitingLoad**

Shown while the component waits for its element trigger.

```vue
<template>
  <ScriptVimeoPlayer :id="331567154">
    <template #awaitingLoad>
      <div class="bg-blue-500 text-white p-5">
        Click to play!
      </div>
    </template>
  </ScriptVimeoPlayer>
</template>
```

**loading**

Shown while the Vimeo SDK loads.

```vue
<template>
  <ScriptVimeoPlayer :id="331567154">
    <template #loading>
      <div class="bg-blue-500 text-white p-5">
        Loading...
      </div>
    </template>
  </ScriptVimeoPlayer>
</template>
```

**placeholder**

Replaces the default Vimeo thumbnail. The slot receives the resolved `placeholder` URL.

```vue
<template>
  <ScriptVimeoPlayer :id="331567154">
    <template #placeholder="{ placeholder }">
      <img :src="placeholder" alt="Video Placeholder">
    </template>
  </ScriptVimeoPlayer>
</template>
```

## [`useScriptVimeoPlayer()`{lang="ts"}](/scripts/vimeo-player){lang="ts"}

Use [`useScriptVimeoPlayer()`{lang="ts"}](/scripts/vimeo-player){lang="ts"} when you need to load the Vimeo Player SDK and create a player programmatically.

```ts
export function useScriptVimeoPlayer<T extends VimeoPlayerApi>(_options?: VimeoPlayerInput) {}
```

For triggers, proxying, and other script options, see [Registry Scripts](/docs/guides/registry-scripts).

::script-types
::

## Example

Loading the Vimeo Player SDK and interacting with it programmatically.

<<< examples/custom-player.vue
