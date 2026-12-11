<script setup lang="ts">
// eslint-disable-next-line ts/ban-ts-comment
// @ts-nocheck

import type Vimeo from '@vimeo/player'
import type { PlayerEventMap, VideoQualityId } from '@vimeo/player'
import type { HTMLAttributes, ImgHTMLAttributes } from 'vue'
import type { ElementScriptTrigger } from '../types'
import { defu } from 'defu'
import { useAsyncData, useHead } from 'nuxt/app'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useScriptTriggerElement } from '../composables/useScriptTriggerElement'
import { useScriptVimeoPlayer } from '../registry/vimeo-player'
import ScriptAriaLoadingIndicator from './ScriptAriaLoadingIndicator.vue'

interface VimeoOptions {
  id?: number | undefined
  url?: string | undefined
  autopause?: boolean | undefined
  autoplay?: boolean | undefined
  background?: boolean | undefined
  byline?: boolean | undefined
  color?: string | undefined
  controls?: boolean | undefined
  dnt?: boolean | undefined
  height?: number | undefined

  interactive_params?: string | undefined
  keyboard?: boolean | undefined
  loop?: boolean | undefined
  maxheight?: number | undefined
  maxwidth?: number | undefined
  muted?: boolean | undefined
  pip?: boolean | undefined
  playsinline?: boolean | undefined
  portrait?: boolean | undefined
  responsive?: boolean | undefined
  speed?: boolean | undefined
  quality?: VideoQualityId | undefined
  texttrack?: string | undefined
  title?: boolean | undefined
  transparent?: boolean | undefined
  width?: number | undefined
}

const props = withDefaults(defineProps<{
  // custom
  trigger?: ElementScriptTrigger
  placeholderAttrs?: ImgHTMLAttributes
  rootAttrs?: HTMLAttributes
  aboveTheFold?: boolean
  vimeoOptions?: VimeoOptions
  id?: number | undefined
  url?: string | undefined
  ratio?: string
  /**
   * Object-fit for the placeholder image.
   *
   * @default 'contain'
   */
  placeholderObjectFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'
}>(), {
  trigger: 'mousedown',
  ratio: '16/9',
  placeholderObjectFit: 'contain',
})

const emits = defineEmits<TEmits>()

defineSlots<{
  default?: () => any
  placeholder?: (props: { placeholder: string | undefined }) => any
  loading?: () => any
  awaitingLoad?: () => any
  error?: () => any
}>()

type EventMap<E extends keyof PlayerEventMap> = [event: PlayerEventMap[E], player: Vimeo]

interface TEmits {
  play: EventMap<'play'>
  playing: EventMap<'playing'>
  pause: EventMap<'pause'>
  ended: EventMap<'ended'>
  timeupdate: EventMap<'timeupdate'>
  progress: EventMap<'progress'>
  seeking: EventMap<'seeking'>
  seeked: EventMap<'seeked'>
  texttrackchange: EventMap<'texttrackchange'>
  chapterchange: EventMap<'chapterchange'>
  cuechange: EventMap<'cuechange'>
  cuepoint: EventMap<'cuepoint'>
  volumechange: EventMap<'volumechange'>
  playbackratechange: EventMap<'playbackratechange'>
  bufferstart: EventMap<'bufferstart'>
  bufferend: EventMap<'bufferend'>
  error: EventMap<'error'>
  loaded: EventMap<'loaded'>
  durationchange: EventMap<'durationchange'>
  fullscreenchange: EventMap<'fullscreenchange'>
  qualitychange: EventMap<'qualitychange'>
  camerachange: EventMap<'camerachange'>
  resize: EventMap<'resize'>
  enterpictureinpicture: EventMap<'enterpictureinpicture'>
  leavepictureinpicture: EventMap<'leavepictureinpicture'>
}

const events: (keyof TEmits)[] = [
  'play',
  'playing',
  'pause',
  'ended',
  'timeupdate',
  'progress',
  'seeking',
  'seeked',
  'texttrackchange',
  'chapterchange',
  'cuechange',
  'cuepoint',
  'volumechange',
  'playbackratechange',
  'bufferstart',
  'bufferend',
  'error',
  'loaded',
  'durationchange',
  'fullscreenchange',
  'qualitychange',
  'camerachange',
  'resize',
  'enterpictureinpicture',
  'leavepictureinpicture',
]

const elVimeo = ref()
const rootEl = ref()

const trigger = useScriptTriggerElement({ trigger: props.trigger, el: rootEl })
let clickTriggered = false
if (props.trigger === 'mousedown' && trigger instanceof Promise) {
  trigger.then((val) => {
    if (val) {
      clickTriggered = true
    }
  })
}
const ready = ref(false)
const { onLoaded, status } = useScriptVimeoPlayer({
  scriptOptions: {
    trigger,
  },
})

if (import.meta.server) {
  // dns-prefetch https://i.vimeocdn.com
  useHead({
    link: [
      {
        rel: props.aboveTheFold ? 'preconnect' : 'dns-prefetch',
        href: 'https://i.vimeocdn.com',
      },
    ],
  })
}

const id = computed(() => {
  return props.vimeoOptions?.id || props.id
})

const videoId = computed(() => `vimeo-embed:${id.value}`)
const { data: payload } = useAsyncData(
  videoId,
  // TODO ideally we cache this
  () => $fetch(`https://vimeo.com/api/oembed.json`, {
    params: {
      url: `https://vimeo.com/${id.value}`,
      format: 'json',
    },
  }),
  {
    lazy: true,
  },
)

const placeholder = computed(() => {
  return payload.value?.thumbnail_url
})

let player: Vimeo | undefined
// we can't directly expose the player as vue will break the proxy
defineExpose({
  play: () => player?.play(),
  pause: () => player?.pause(),
  getDuration: () => player?.getDuration(),
  getCurrentTime: () => player?.getCurrentTime(),
  setCurrentTime: (time: number) => player?.setCurrentTime(time),
  getVolume: () => player?.getVolume(),
  setVolume: (volume: number) => player?.setVolume(volume),
  getPaused: () => player?.getPaused(),
  getEnded: () => player?.getEnded(),
  getLoop: () => player?.getLoop(),
  setLoop: (loop: boolean) => player?.setLoop(loop),
  getPlaybackRate: () => player?.getPlaybackRate(),
  setPlaybackRate: (rate: number) => player?.setPlaybackRate(rate),
})

const width = computed(() => {
  return props.vimeoOptions?.width || elVimeo.value?.parentNode?.offsetWidth || 640
})

const height = computed(() => {
  return props.vimeoOptions?.height || elVimeo.value?.parentNode?.offsetHeight || 480
})

onMounted(() => {
  // @ts-ignore failing for end users
  onLoaded(async ({ Vimeo }) => {
    // Do Not Track stops Vimeo setting new cookies, matching the YouTube nocookie default
    const vimeoOptions = { ...props.vimeoOptions, dnt: props.vimeoOptions?.dnt ?? true }
    if (!vimeoOptions.id && props.id) {
      vimeoOptions.id = props.id
    }
    if (!vimeoOptions.url && props.url) {
      vimeoOptions.url = props.url
    }
    vimeoOptions.width = width.value
    vimeoOptions.height = height.value
    player = new Vimeo.Player(elVimeo.value, vimeoOptions)
    if (clickTriggered) {
      player!.play()
      clickTriggered = false
    }
    for (const event of events) {
      player!.on(event, (e: EventMap<typeof event>) => {
        // @ts-expect-error ts isn't able to infer the correct event type
        emits(event, e, player)
        if (event === 'loaded')
          ready.value = true
      })
    }
  })
})

watch(() => props.id, (v) => {
  if (v) {
    player?.loadVideo(Number(v))
  }
})
watch(status, (status) => {
  if (status === 'error') {
    // @ts-expect-error untyped
    emits('error')
  }
})

// Keyboard accessibility: dispatch the configured trigger event on Enter/Space
// so users navigating via keyboard can activate the placeholder.
const keyboardTriggerable = computed(() => {
  if (ready.value)
    return false
  const triggers = Array.isArray(props.trigger)
    ? props.trigger
    : [props.trigger]
  return triggers.some(t => typeof t === 'string' && ![
    'immediate',
    'onNuxtReady',
    'visibility',
    'visible',
  ].includes(t))
})

function onPlaceholderKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ')
    return
  e.preventDefault()
  if (!rootEl.value)
    return
  const triggers = (Array.isArray(props.trigger)
    ? props.trigger
    : [props.trigger]).filter(Boolean) as string[]
  for (const t of triggers) {
    if (typeof t !== 'string')
      continue
    if ([
      'immediate',
      'onNuxtReady',
      'visibility',
      'visible',
    ].includes(t)) {
      continue
    }
    rootEl.value.dispatchEvent(new Event(t, { bubbles: false }))
  }
}

const rootAttrs = computed(() => {
  const interactive = keyboardTriggerable.value
  return defu(props.rootAttrs, {
    'aria-busy': status.value === 'loading',
    'aria-label': status.value === 'awaitingLoad'
      ? (interactive ? 'Play video' : 'Vimeo Player - Placeholder')
      : status.value === 'loading'
        ? 'Vimeo Player - Loading'
        : 'Vimeo Player - Loaded',
    'aria-live': 'polite',
    'role': interactive ? 'button' : 'application',
    'tabindex': interactive ? 0 : undefined,
    'style': {
      '--vimeo-ratio': props.ratio,
      'maxWidth': '100%',
      'width': `auto`,
      'height': 'auto',
      'aspectRatio': props.ratio,
      'position': 'relative',
      'backgroundColor': 'black',
    },
    ...(trigger instanceof Promise
      ? trigger.ssrAttrs || {}
      : {}),
  }) as HTMLAttributes
})

const placeholderAttrs = computed(() => {
  return defu(props.placeholderAttrs, {
    src: placeholder.value,
    alt: 'Play video',
    loading: props.aboveTheFold ? 'eager' : 'lazy',
    // @ts-expect-error untyped
    fetchpriority: props.aboveTheFold ? 'high' : undefined,
    style: {
      cursor: 'pointer',
      width: '100%',
      objectFit: props.placeholderObjectFit,
      height: '100%',
    },
  } satisfies ImgHTMLAttributes)
})

// destroy() (not unload()) unbinds every player.on() handler and removes the
// SDK's global window `message` listener; unload() only resets the video and
// would leak the player instance + its handler closures on every unmount.
onBeforeUnmount(() => {
  const currentPlayer = player
  player = undefined
  void currentPlayer?.destroy().catch((error) => {
    // The iframe may already have been detached by Vue; destroy is best-effort.
    if (import.meta.dev)
      console.warn('[nuxt-scripts] Vimeo player cleanup failed:', error)
  })
})
</script>

<template>
  <div ref="rootEl" v-bind="rootAttrs" @keydown="keyboardTriggerable ? onPlaceholderKeydown($event) : undefined">
    <div v-show="ready" ref="elVimeo" class="vimeo-player" />
    <slot v-if="!ready" v-bind="payload" :placeholder="placeholder" name="placeholder">
      <img v-if="placeholder" v-bind="placeholderAttrs">
    </slot>
    <slot v-if="status === 'loading'" name="loading">
      <ScriptAriaLoadingIndicator color="white" />
    </slot>
    <slot v-if="status === 'awaitingLoad'" name="awaitingLoad" />
    <slot v-else-if="status === 'error'" name="error" />
    <slot />
  </div>
</template>

<style>
.vimeo-player iframe {
  height: auto;
  aspect-ratio: var(--vimeo-ratio, 16/9);
  width: 100%;
  max-width: 100% !important;
}
</style>
