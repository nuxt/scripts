const CONSENT_TRIGGER = Symbol.for('nuxt-scripts:consent-trigger')

/**
 * Brands a trigger promise as consent-gated, so `useScript()` can skip the
 * inherited `defaultScriptOptions.warmupStrategy` for it.
 */
export function markConsentTrigger<T extends Promise<unknown>>(trigger: T): T {
  Object.defineProperty(trigger, CONSENT_TRIGGER, { value: true })
  return trigger
}

export function isConsentTrigger(trigger: unknown): boolean {
  return trigger instanceof Promise && (trigger as { [CONSENT_TRIGGER]?: boolean })[CONSENT_TRIGGER] === true
}
