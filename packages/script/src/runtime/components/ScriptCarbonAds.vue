<script setup lang="ts">
import type { ElementScriptTrigger } from '#nuxt-scripts/types'
import { withQuery } from 'ufo'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useScriptTriggerElement } from '../composables/useScriptTriggerElement'

const props = defineProps<{
  serve: string
  placement: string
  format: string
  /**
   * Defines the trigger event to load the script.
   */
  trigger?: ElementScriptTrigger
}>()

const emit = defineEmits<{
  error: [error: string | Event]
  ready: [HTMLScriptElement]
}>()

defineSlots<{
  awaitingLoad?: () => any
  loading?: () => any
  error?: () => any
}>()

const attrId = `_carbonads_js`
const carbonadsEl = ref<HTMLElement | null>(null)
// syncs to useScript status
const status = ref('awaitingLoad')
let scriptEl: HTMLScriptElement | undefined

function loadCarbon() {
  if (!carbonadsEl.value) {
    return
  }
  status.value = 'loading'
  const script = document.createElement('script')
  scriptEl = script
  script.setAttribute('src', withQuery('https://cdn.carbonads.com/carbon.js', {
    serve: props.serve,
    placement: props.placement,
    format: props.format,
  }))
  script.setAttribute('id', attrId)
  script.onerror = (err) => {
    if (status.value !== 'error') {
      status.value = 'error'
      emit('error', err)
    }
  }
  script.onload = () => {
    if (status.value !== 'loaded') {
      status.value = 'loaded'
      emit('ready', script)
    }
  }
  // carbon.js resolves #_carbonads_js by id, so only one may exist at a time
  document.getElementById(attrId)?.remove()
  carbonadsEl.value.appendChild(script)
}

const trigger = useScriptTriggerElement({ trigger: props.trigger, el: carbonadsEl })
onMounted(() => {
  if (trigger === 'onNuxtReady') {
    loadCarbon()
  }
  else {
    trigger.then((triggered) => {
      if (triggered)
        loadCarbon()
    })
  }
})

const rootAttrs = computed(() => {
  return {
    ...(trigger instanceof Promise
      ? trigger.ssrAttrs || {}
      : {}),
  }
})

onBeforeUnmount(() => {
  if (scriptEl) {
    scriptEl.onload = null
    scriptEl.onerror = null
    // a pending carbon.js ad callback reads #_carbonads_js.src unguarded, so park
    // the already-executed script in <head> rather than removing it. When a newer
    // instance already owns the id, parking would restore a stale placement.
    const owner = document.getElementById(attrId)
    if (!owner || owner === scriptEl)
      document.head.appendChild(scriptEl)
    scriptEl = undefined
  }
})
</script>

<template>
  <div ref="carbonadsEl" v-bind="rootAttrs">
    <slot v-if="status === 'awaitingLoad'" name="awaitingLoad" />
    <slot v-else-if="status === 'loading'" name="loading" />
    <slot v-else-if="status === 'error'" name="error" />
  </div>
</template>
