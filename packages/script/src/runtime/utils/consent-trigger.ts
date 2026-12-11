const CONSENT_TRIGGER = Symbol.for('nuxt-scripts:consent-trigger')
const CONSENT_LOAD = Symbol.for('nuxt-scripts:consent-load')

/**
 * Unhead's function trigger form: it receives the script's `load` and returns a cleanup.
 */
export type ConsentLoadTrigger = (load: () => void) => () => void

/**
 * Brands a trigger promise as consent-gated, so `useScript()` can skip the
 * inherited `defaultScriptOptions.warmupStrategy` for it.
 *
 * `onLoad` lets `useScript()` load the script directly, so consent is checked
 * in the same step as the load instead of a few microtasks before it.
 */
export function markConsentTrigger<T extends Promise<unknown>>(trigger: T, onLoad?: ConsentLoadTrigger): T {
  Object.defineProperty(trigger, CONSENT_TRIGGER, { value: true })
  if (onLoad)
    Object.defineProperty(trigger, CONSENT_LOAD, { value: onLoad })
  return trigger
}

export function isConsentTrigger(trigger: unknown): boolean {
  return trigger instanceof Promise && (trigger as { [CONSENT_TRIGGER]?: boolean })[CONSENT_TRIGGER] === true
}

export function getConsentLoadTrigger(trigger: unknown): ConsentLoadTrigger | undefined {
  return isConsentTrigger(trigger)
    ? (trigger as { [CONSENT_LOAD]?: ConsentLoadTrigger })[CONSENT_LOAD]
    : undefined
}
