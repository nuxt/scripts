<script setup lang="ts">
import type { ElementScriptTrigger } from '#nuxt-scripts/types'
import { callOnce } from 'nuxt/app'
import { computed, onMounted, ref, watch } from 'vue'
import { useScriptTriggerElement } from '../composables/useScriptTriggerElement'
import { useScriptGoogleAdsense } from '../registry/google-adsense'
import { scriptRuntimeConfig } from '../utils'

const props = withDefaults(defineProps<{
  dataAdClient: string
  dataAdSlot: string
  dataAdFormat?: 'auto' | 'rectangle' | 'vertical' | 'horizontal' | 'fluid' | 'autorelaxed'
  dataAdLayout?: 'in-article' | 'image-top' | 'image-side' | 'text-only'
  dataAdLayoutKey?: string
  dataFullWidthResponsive?: boolean
  /**
   * Defines the trigger event to load the script.
   */
  trigger?: ElementScriptTrigger
}>(), {
  dataFullWidthResponsive: true,
  dataAdFormat: undefined, // Preserve previous behavior
})

const emits = defineEmits<{
  // our emit
  ready: [e: ReturnType<typeof useScriptGoogleAdsense>]
  error: []
}>()

defineSlots<{
  awaitingLoad?: () => any
  loading?: () => any
  error?: () => any
}>()

const rootEl = ref(null)
const trigger = useScriptTriggerElement({ trigger: props.trigger, el: rootEl })

const scriptConfig = scriptRuntimeConfig('googleAdsense')
const addClient = computed(() => {
  return props.dataAdClient || scriptConfig?.client
})

const instance = useScriptGoogleAdsense({
  client: addClient.value,
  scriptOptions: {
    trigger,
  },
})

const { status } = instance

function pushAdSlot() {
  (window.adsbygoogle = window.adsbygoogle || []).push({})
}

onMounted(() => {
  if (import.meta.dev) {
    callOnce(() => pushAdSlot())
  }
  else {
    pushAdSlot()
  }

  watch(status, (val) => {
    if (val === 'loaded') {
      emits('ready', instance)
    }
    else if (val === 'error') {
      emits('error')
    }
  })
})

const rootAttrs = computed(() => {
  return {
    ...(trigger instanceof Promise
      ? trigger.ssrAttrs || {}
      : {}),
  }
})
</script>

<template>
  <div>
    <ins
      ref="rootEl"
      class="adsbygoogle"
      style="display: block;"
      :data-ad-client="addClient"
      :data-ad-slot="dataAdSlot"
      :data-ad-format="dataAdFormat"
      :data-ad-layout="dataAdLayout"
      :data-ad-layout-key="dataAdLayoutKey"
      :data-full-width-responsive="dataFullWidthResponsive"
      v-bind="rootAttrs"
    />
    <slot v-if="status === 'awaitingLoad'" name="awaitingLoad" />
    <slot v-else-if="status === 'loading'" name="loading" />
    <slot v-else-if="status === 'error'" name="error" />
  </div>
</template>
