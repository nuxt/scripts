import type { LuxGlobal, UserConfig } from '@speedcurve/lux'
import type { InferInput } from 'valibot'
import type { RouteLocationNormalized } from 'vue-router'
import type { RegistryScriptInput, UseScriptContext } from '#nuxt-scripts/types'
import { useHead, useNuxtApp, useRouter } from 'nuxt/app'
import { speedcurveLuxSnippet } from '#build/nuxt-scripts-snippets'
import { logger } from '../logger'
import { useRegistryScript } from '../utils'
import { afterNextPaint } from '../utils/after-next-paint'
import { SpeedCurveOptions } from './schemas'

export { SpeedCurveOptions }

export interface SpeedCurveApi {
  LUX: LuxGlobal
}

declare global {
  interface Window {
    LUX?: LuxGlobal
    LUX_ae?: ErrorEvent[]
    LUX_al?: PerformanceEntry[]
  }
}

export type SpeedCurveInput = Omit<RegistryScriptInput<typeof SpeedCurveOptions>, 'label'> & Omit<UserConfig, 'label'> & {
  label?: string | ((to: RouteLocationNormalized) => string | false) | false
}

/** Schema keys consumed by `useScriptSpeedCurve` itself, never forwarded to LUX. */
type ComposableOnlyKey = 'id' | 'spaMode' | 'autoTrackSpaNavigations'
type ForwardedKey = Exclude<keyof InferInput<typeof SpeedCurveOptions>, ComposableOnlyKey>

// Listed rather than derived from `SpeedCurveOptions.entries`, so a production build
// drops the schema and valibot with it. The type guards below fail to compile if this
// list and the schema drift apart.
const LUX_USER_CONFIG_KEYS = [
  'label',
  'samplerate',
  'sendBeaconOnPageHidden',
  'trackErrors',
  'maxErrors',
  'minMeasureTime',
  'maxMeasureTime',
  'newBeaconOnPageShow',
  'trackHiddenPages',
  'cookieDomain',
] as const satisfies readonly (ForwardedKey & keyof UserConfig)[]

type AssertNever<T extends never> = T
type _AllForwardedKeysListed = AssertNever<Exclude<ForwardedKey, typeof LUX_USER_CONFIG_KEYS[number]>>

/**
 * The caller's trigger, except `server`: that would run lux.js before `clientInit`
 * applies the LUX config, so `samplerate` and friends would arrive too late.
 */
function resolveTrigger(options: SpeedCurveInput) {
  const trigger = options.scriptOptions?.trigger
  if (import.meta.dev && trigger === 'server')
    logger.warn('SpeedCurve does not support `trigger: \'server\'`, loading on `client` instead so the LUX config applies before lux.js runs.')
  return trigger && trigger !== 'server'
    ? trigger
    : 'client'
}

let luxWired = false
let teardownAutoTracker = () => {}

export function useScriptSpeedCurve<T extends SpeedCurveApi>(_options?: SpeedCurveInput): UseScriptContext<T> {
  return useRegistryScript<T, typeof SpeedCurveOptions>('speedcurve', options => ({
    scriptInput: {
      src: `https://cdn.speedcurve.com/js/lux.js?id=${options.id}`,
      crossorigin: 'anonymous',
    },
    schema: import.meta.dev
      ? SpeedCurveOptions
      : undefined,
    scriptOptions: {
      // Load on client hydration unless the user chose a later trigger.
      trigger: resolveTrigger(options as unknown as SpeedCurveInput),
      use: () => ({ LUX: window.LUX! } as T),
      beforeInit: () => {
        if (!speedcurveLuxSnippet)
          return

        useHead({
          script: [
            {
              key: 'speedcurve-lux-primer',
              tagPosition: 'head',
              tagPriority: 'critical',
              innerHTML: speedcurveLuxSnippet,
            },
          ],
        })
      },
    },
    clientInit: import.meta.server
      ? undefined
      : () => {
          const input = options as unknown as SpeedCurveInput
          applyConfig(input)
          if (options.spaMode && options.autoTrackSpaNavigations !== false)
            installAutoTracker(input)
        },
  }), _options as unknown as RegistryScriptInput<typeof SpeedCurveOptions>) as UseScriptContext<T>
}

export function applyConfig(options: SpeedCurveInput): void {
  const lux = window.LUX as Record<string, unknown> | undefined
  if (!lux)
    return
  for (const k of LUX_USER_CONFIG_KEYS) {
    const v = (options as Record<string, unknown>)[k as string]
    if (v === undefined)
      continue
    // label may be a function or false (handled by installAutoTracker); only pass strings to LUX directly
    if (k === 'label' && typeof v !== 'string')
      continue
    lux[k as string] = v
  }
}

export function installAutoTracker(options?: SpeedCurveInput): void {
  if (luxWired)
    return
  luxWired = true

  const router = useRouter()
  const nuxt = useNuxtApp()

  // For SPA-only apps (no SSR), the first beforeEach fires for the initial
  // client-side render — not a user navigation. Skip startSoftNavigation.
  let pendingInitial = nuxt.payload?.serverRendered === false

  const label = options?.label === false
    ? null
    : typeof options?.label === 'function'
      ? options.label
      : (to: RouteLocationNormalized) => String(to.name ?? to.path)

  const stopBeforeEach = router.beforeEach((to) => {
    const lux = window.LUX
    if (!lux)
      return
    if (pendingInitial) {
      pendingInitial = false
      if (label) {
        const nextLabel = label(to)
        if (nextLabel !== false)
          lux.label = nextLabel
      }
      return
    }
    lux.startSoftNavigation()
    if (label) {
      const nextLabel = label(to)
      if (nextLabel !== false)
        lux.label = nextLabel
    }
  })

  // If a guard cancels navigation, seal the phantom beacon with a filterable tag.
  const stopAfterEach = router.afterEach((_to, _from, failure) => {
    if (!failure)
      return
    const lux = window.LUX
    if (!lux)
      return
    lux.markLoadTime()
    lux.addData('luxNavFailed', '1')
  })

  const pendingPaints = new Set<{ cancel: () => void }>()
  const stopPageFinish = nuxt.hook('page:finish', () => {
    const pending = {
      cancel: () => {},
    }
    pendingPaints.add(pending)
    pending.cancel = afterNextPaint(() => {
      pendingPaints.delete(pending)
      window.LUX?.markLoadTime()
    })
  })

  let stopAppUnmount = () => {}
  const cleanup = () => {
    if (!luxWired)
      return
    luxWired = false
    stopBeforeEach()
    stopAfterEach()
    stopPageFinish()
    stopAppUnmount()
    for (const pending of pendingPaints)
      pending.cancel()
    pendingPaints.clear()
    teardownAutoTracker = () => {}
  }
  stopAppUnmount = nuxt.hook('app:unmount' as any, cleanup)
  teardownAutoTracker = cleanup
}

if (import.meta.hot)
  import.meta.hot.dispose(() => teardownAutoTracker())
