import type { Ref } from 'vue'
import type { ConsentScriptTriggerOptions } from '../types'
import type { ConsentLoadTrigger } from '../utils/consent-trigger'
import { onNuxtReady, requestIdleCallback, tryUseNuxtApp } from 'nuxt/app'
import { isRef, ref, toValue, watch } from 'vue'
import { markConsentTrigger } from '../utils/consent-trigger'

interface UseConsentScriptTriggerApi extends Promise<void> {
  /**
   * A function that can be called to accept the consent and load the script.
   */
  accept: () => void
  /**
   * A function that can be called to revoke consent and signal the script should be unloaded.
   */
  revoke: () => void
  /**
   * Reactive reference to the consent state
   */
  consented: Ref<boolean>
}

/**
 * Load a script once consent has been provided either through a resolvable `consent` or calling the `accept` method.
 * Supports revoking consent via the reactive `consented` ref. Consumers should watch `consented` to react to revocation.
 * @param options
 */
export function useScriptTriggerConsent(options?: ConsentScriptTriggerOptions): UseConsentScriptTriggerApi {
  if (import.meta.server) {
    const p = new Promise<void>(() => {}) as UseConsentScriptTriggerApi
    p.accept = () => {}
    p.revoke = () => {}
    p.consented = ref(false)
    return markConsentTrigger(p)
  }

  const consented = ref<boolean>(false)
  const nuxtApp = tryUseNuxtApp()

  // Setup initial consent value
  if (options?.consent) {
    if (isRef(options?.consent)) {
      watch(options.consent, (_val) => {
        const val = toValue(_val)
        consented.value = Boolean(val)
      }, { immediate: true, flush: 'sync' })
    }
    // check for boolean primitive
    else if (typeof options?.consent === 'boolean') {
      consented.value = options?.consent
    }
    // consent is a promise
    else if (options?.consent instanceof Promise) {
      options.consent
        .then((res) => {
          consented.value = typeof res === 'boolean'
            ? res
            : true
        })
        .catch(() => {
          consented.value = false
        })
    }
  }

  // `useScript()` hands each script's `load` to `onLoad`; they run when the gate opens. Each
  // registration gets its own entry, so one cleanup cannot drop another registration of the same load.
  const queue = new Set<{ load: () => void }>()
  let open = false
  // Counts grants, so a post-consent trigger from an earlier grant cannot open the gate.
  let grants = 0
  const onLoad: ConsentLoadTrigger = (load) => {
    if (open && consented.value) {
      load()
      return () => {}
    }
    const entry = { load }
    queue.add(entry)
    return () => {
      queue.delete(entry)
    }
  }

  const promise = new Promise<void>((_resolve) => {
    // A post-consent trigger may finish after consent was revoked; only open the gate while consent holds.
    // Both watchers flush synchronously so `consented` is current when a trigger finishes. The gate waits
    // for the next task, so a revoke anywhere in the current task cancels the load. Consent is checked
    // again in the same step as each load, and a later grant runs the post-consent trigger again.
    const release = (grant: number) => {
      if (!consented.value || grant !== grants)
        return
      setTimeout(() => {
        if (!consented.value || grant !== grants)
          return
        open = true
        _resolve()
        // A load can revoke consent, for example from a status watcher. Check before each load;
        // skipped loads stay queued for the next grant.
        for (const entry of queue) {
          if (!consented.value || grant !== grants)
            return
          queue.delete(entry)
          entry.load()
        }
      })
    }
    watch(consented, (newValue, oldValue) => {
      if (!newValue)
        open = false
      if (newValue && !oldValue) {
        // Consent granted - load script
        const grant = ++grants
        const resolve = () => release(grant)
        const runner = nuxtApp?.runWithContext || ((cb: () => void) => cb())
        if (options?.postConsentTrigger instanceof Promise) {
          options.postConsentTrigger.then(() => runner(resolve))
          return
        }
        if (typeof options?.postConsentTrigger === 'function') {
          // check if function has an argument
          if (options?.postConsentTrigger.length === 1) {
            options.postConsentTrigger(resolve)
            return
          }
          // else it's returning a promise to await
          const val = (options.postConsentTrigger as (() => Promise<any>))()
          if (val instanceof Promise) {
            return val.then(() => runner(resolve))
          }
          return
        }
        if (options?.postConsentTrigger === 'onNuxtReady') {
          const idleTimeout = options?.postConsentTrigger
            ? (nuxtApp ? onNuxtReady : requestIdleCallback)
            : (cb: () => void) => cb()
          runner(() => idleTimeout(resolve))
          return
        }
        // other trigger not supported
        runner(resolve)
      }
      // Revoking before the post-consent trigger finishes cancels the load. Once resolved, a promise
      // cannot be rejected, so consumers should watch `consented` to react to later revocation.
    }, { immediate: true, flush: 'sync' })
  }) as UseConsentScriptTriggerApi

  // we augment the promise with a consent API
  promise.accept = () => {
    consented.value = true
  }

  promise.revoke = () => {
    consented.value = false
  }

  promise.consented = consented

  return markConsentTrigger(promise as UseConsentScriptTriggerApi, onLoad)
}
