---
title: YouTube Player
description: Show performance-optimized YouTube videos in your Nuxt app.
seoTitle: Lazy YouTube Player Embed for Nuxt
seoDescription: Embed YouTube videos in Nuxt with a lazy thumbnail. The iframe player loads only when the visitor interacts, and a typed composable controls playback.
links:
  - label: useScriptYouTubePlayer
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/registry/youtube-player/index.ts
    size: xs
  - label: "<ScriptYouTubePlayer>"
    icon: i-simple-icons-github
    to: https://github.com/nuxt/scripts/blob/main/packages/script/src/runtime/components/ScriptYouTubePlayer.vue
    size: xs
---

[YouTube](https://youtube.com/) hosts videos and provides an iframe player API.

Nuxt Scripts provides a [`useScriptYouTubePlayer()`{lang="ts"}](/scripts/youtube-player){lang="ts"} composable and a headless [`<ScriptYouTubePlayer>`{lang="html"}](/scripts/youtube-player){lang="html"} component for controlling the YouTube player.

::script-stats
::

::script-docs
::

## Types

Install `@types/youtube` for full TypeScript support.

```bash
pnpm add -D @types/youtube
```

## [`<ScriptYouTubePlayer>`{lang="html"}](/scripts/youtube-player){lang="html"}

[`<ScriptYouTubePlayer>`{lang="html"}](/scripts/youtube-player){lang="html"} wraps [`useScriptYouTubePlayer()`{lang="ts"}](/scripts/youtube-player){lang="ts"} with a lazy thumbnail and a headless player UI.

An [Element Event Trigger](/docs/guides/script-triggers#element-event-triggers) delays the iframe API and player until the configured event fires.

The default event is `mousedown`.

### Demo

::code-group

:youtube-demo{label="Output"}

<<< examples/player.vue [Input]

::

### Privacy

The `<ScriptYouTubePlayer>`{lang="html"} component uses YouTube's privacy-enhanced `https://www.youtube-nocookie.com` host by default. See YouTube's [embed instructions](https://support.google.com/youtube/answer/171780) for details.

To use the standard cookie-enabled host, set the `cookies` prop.

```vue
<ScriptYouTubePlayer video-id="d_IFKP1Ofq0" cookies />
```

### Placeholder

The YouTube Player placeholder is a 1280x720 WebP image that is lazy-loaded by default.

Set `thumbnailSize` to change the placeholder size. Set `webp` to `false` for a JPEG thumbnail.

```vue
<ScriptYouTubePlayer video-id="d_IFKP1Ofq0" thumbnail-size="maxresdefault" />
```

For finer control, set `placeholderAttrs` or replace the image through the `#placeholder` slot.

#### Eager Loading

For an above-the-fold video, load the thumbnail eagerly or replace it through the `#placeholder` slot.

::code-group

```vue [Placeholder Attrs]
<ScriptYouTubePlayer above-the-fold />
```

```vue [Placeholder Slot]
<ScriptYouTubePlayer>
  <template #placeholder="{ placeholder }">
    <img :src="placeholder" alt="Video Placeholder">
  </template>
</ScriptYouTubePlayer>
```

::

### Component API

See the [Facade Component API](/docs/guides/facade-components#facade-components-api) for full props, events, and slots.

### Events

The component forwards the six events below. At runtime, each handler receives only the event object shown here. A failure while loading the iframe API also emits `error` with no arguments. The component's current TypeScript declaration lists a second `YT.Player` argument for five events, but that argument is not emitted. The YouTube API defines `onAutoplayBlocked` too, but the component does not currently forward it. See [Player Events](https://developers.google.com/youtube/iframe_api_reference#Events) for payload details.

```ts
const emits = defineEmits<{
  'ready': [e: YT.PlayerEvent]
  'state-change': [e: YT.OnStateChangeEvent]
  'playback-quality-change': [e: YT.OnPlaybackQualityChangeEvent]
  'playback-rate-change': [e: YT.OnPlaybackRateChangeEvent]
  'error': [e: YT.OnErrorEvent]
  'api-change': [e: YT.PlayerEvent]
}>()
```

### Slots

Use the slots to control the facade around the player.

**default**

Always visible.

```vue
<template>
  <ScriptYouTubePlayer video-id="d_IFKP1Ofq0">
    <div class="bg-blue-500 text-white p-5">
      Video by Nuxt
    </div>
  </ScriptYouTubePlayer>
</template>
```

**awaitingLoad**

Shown while the component waits for its element trigger.

```vue
<template>
  <ScriptYouTubePlayer video-id="d_IFKP1Ofq0">
    <template #awaitingLoad>
      <div class="bg-blue-500 text-white p-5">
        Click to play!
      </div>
    </template>
  </ScriptYouTubePlayer>
</template>
```

**loading**

Shown while the iframe API loads.

```vue
<template>
  <ScriptYouTubePlayer video-id="d_IFKP1Ofq0">
    <template #loading>
      <div class="bg-blue-500 text-white p-5">
        Loading...
      </div>
    </template>
  </ScriptYouTubePlayer>
</template>
```

**placeholder**

Replaces the default YouTube thumbnail. The slot receives the computed `placeholder` URL.

```vue
<template>
  <ScriptYouTubePlayer video-id="d_IFKP1Ofq0">
    <template #placeholder="{ placeholder }">
      <img :src="placeholder" alt="Video Placeholder">
    </template>
  </ScriptYouTubePlayer>
</template>
```

## [`useScriptYouTubePlayer()`{lang="ts"}](/scripts/youtube-player){lang="ts"}

Use [`useScriptYouTubePlayer()`{lang="ts"}](/scripts/youtube-player){lang="ts"} when you need to load the iframe API and create a player programmatically.

```ts
export function useScriptYouTubePlayer<T extends YouTubePlayerApi>(_options: YouTubePlayerInput) {}
```

For triggers, proxying, and other script options, see [Registry Scripts](/docs/guides/registry-scripts).

::script-types
::

## Example

Loading the YouTube Player SDK and interacting with it programmatically.

<<< examples/custom-player.vue
