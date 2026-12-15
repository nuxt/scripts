<script setup lang="ts">
import type {
  Components,
  CreateInstanceOptions,
  PageTypes,
  PayPalV6Namespace,
  SdkInstance,
} from '@paypal/paypal-js/sdk-v6'
import type { HTMLAttributes, ReservedProps } from 'vue'
import type { ElementScriptTrigger } from '#nuxt-scripts/types'
import type { PayPalInput } from '../registry/paypal'
import { defu } from 'defu'
import { computed, onBeforeUnmount, onMounted, ref, resolveComponent, shallowRef } from 'vue'
import { useScriptTriggerElement } from '../composables/useScriptTriggerElement'
import { useScriptPayPal } from '../registry/paypal'
import { scriptRuntimeConfig } from '../utils'

const props = withDefaults(defineProps<{
  /**
   * Customize the root element attributes.
   */
  rootAttrs?: HTMLAttributes & ReservedProps & Record<string, unknown>
  /**
   * Defines the trigger event to load the script.
   */
  trigger?: ElementScriptTrigger
  /**
   * Client ID or client token for PayPal SDK v6 authentication.
   */
  clientId?: string
  /**
   * Server-generated client token for SDK v6.
   */
  clientToken?: string
  /**
   * The v6 SDK components to load.
   * @default ['paypal-payments']
   */
  components?: Components[]
  /**
   * The page type context hint.
   */
  pageType?: PageTypes
  /**
   * The locale for the SDK (BCP-47 code).
   */
  locale?: string
  /**
   * The merchant ID(s).
   */
  merchantId?: string | string[]
  /**
   * Partner attribution ID for revenue sharing.
   */
  partnerAttributionId?: string
  /**
   * The paypal script options.
   */
  paypalScriptOptions?: Partial<PayPalInput>
}>(), {
  trigger: 'visible',
  components: () => ['paypal-payments'] as Components[],
  paypalScriptOptions: () => ({}),
})

const emit = defineEmits<{
  ready: [instance: SdkInstance<Components[]>]
  error: [error: unknown]
}>()

defineSlots<{
  default?: (props: { sdkInstance: SdkInstance<Components[]> | undefined }) => any
  placeholder?: () => any
  loading?: () => any
  awaitingLoad?: () => any
  error?: () => any
}>()

const el = ref<HTMLDivElement | null>(null)
const rootEl = ref<HTMLDivElement | null>(null)
const ready = ref(false)
const failed = ref(false)
const sdkInstance = shallowRef<SdkInstance<Components[]>>()
let disposed = false

// Props win over the registry config (`NUXT_PUBLIC_SCRIPTS_PAYPAL_CLIENT_ID`).
const registryConfig = scriptRuntimeConfig('paypal') as Partial<PayPalInput> | undefined
function resolveAuth() {
  const clientToken = props.clientToken || (props.clientId ? undefined : registryConfig?.clientToken)
  return clientToken
    ? { clientToken }
    : { clientId: props.clientId || registryConfig?.clientId }
}

const trigger = useScriptTriggerElement({ trigger: props.trigger, el: rootEl })
const { onLoaded, status } = useScriptPayPal({
  ...resolveAuth(),
  ...props.paypalScriptOptions,
  scriptOptions: {
    ...props.paypalScriptOptions.scriptOptions,
    trigger,
  },
})

onMounted(() => {
  onLoaded(async ({ paypal }: { paypal: PayPalV6Namespace }) => {
    if (!el.value)
      return
    const instanceOptions = {
      ...resolveAuth(),
      components: props.components,
      ...(props.pageType && { pageType: props.pageType }),
      ...(props.locale && { locale: props.locale }),
      ...(props.merchantId && { merchantId: props.merchantId }),
      ...(props.partnerAttributionId && { partnerAttributionId: props.partnerAttributionId }),
    } as CreateInstanceOptions<Components[]>

    try {
      const instance = await paypal.createInstance(instanceOptions)
      if (disposed)
        return
      sdkInstance.value = instance
      ready.value = true
      emit('ready', sdkInstance.value)
    }
    catch (err) {
      if (disposed)
        return
      sdkInstance.value = undefined
      failed.value = true
      emit('error', err)
    }
  })
})

onBeforeUnmount(() => {
  disposed = true
  sdkInstance.value = undefined
})

defineExpose({
  /** The PayPal SDK v6 instance for creating payment sessions, checking eligibility, etc. */
  sdkInstance,
})

const ScriptLoadingIndicator = resolveComponent('ScriptLoadingIndicator')

const rootAttrs = computed(() => {
  return defu(props.rootAttrs, {
    'aria-busy': status.value === 'loading',
    'aria-label': status.value === 'awaitingLoad'
      ? 'PayPal Script Placeholder'
      : status.value === 'loading'
        ? 'PayPal Loading'
        : 'PayPal',
    'aria-live': 'polite',
    'role': 'application',
    ...(trigger instanceof Promise
      ? trigger.ssrAttrs || {}
      : {}),
  } satisfies HTMLAttributes)
})
</script>

<template>
  <div ref="rootEl" v-bind="rootAttrs">
    <div ref="el">
      <slot v-if="ready" name="default" :sdk-instance="sdkInstance" />
    </div>
    <slot v-if="status !== 'error' && !ready && !failed" name="placeholder">
      placeholder
    </slot>
    <slot v-if="status !== 'awaitingLoad' && status !== 'error' && !ready && !failed" name="loading">
      <ScriptLoadingIndicator color="black" />
    </slot>
    <slot v-if="status === 'awaitingLoad'" name="awaitingLoad" />
    <slot v-else-if="status === 'error' || failed" name="error" />
  </div>
</template>
