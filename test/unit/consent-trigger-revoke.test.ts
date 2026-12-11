import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useScriptTriggerConsent } from '../../packages/script/src/runtime/composables/useScriptTriggerConsent'

vi.mock('nuxt/app', () => ({
  onNuxtReady: (callback: () => void) => callback(),
  requestIdleCallback: (callback: () => void) => callback(),
  tryUseNuxtApp: () => null,
}))

function getPromiseState(promise: Promise<unknown>) {
  const pending = {}
  return Promise.race([promise, pending])
    .then(value => value === pending ? 'pending' : 'fulfilled')
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('useScriptTriggerConsent revoke during postConsentTrigger', () => {
  it('does not load when consent is revoked before a promise post trigger settles', async () => {
    const gate = deferred()
    const postConsentTrigger = vi.fn(() => gate.promise)
    const trigger = useScriptTriggerConsent({ postConsentTrigger })

    trigger.accept()
    await nextTick()
    expect(postConsentTrigger).toHaveBeenCalledOnce()

    trigger.revoke()
    await nextTick()
    gate.resolve()
    await gate.promise

    expect(await getPromiseState(trigger)).toBe('pending')
  })

  it('does not load when consent is revoked before a callback post trigger fires', async () => {
    let release: (() => void) | undefined
    const trigger = useScriptTriggerConsent({
      postConsentTrigger: (fn: () => void) => {
        release = fn
      },
    })

    trigger.accept()
    await nextTick()
    expect(release).toBeTypeOf('function')

    trigger.revoke()
    await nextTick()
    release!()

    expect(await getPromiseState(trigger)).toBe('pending')
  })

  it('does not load when a consent ref turns false just before the post trigger fires', async () => {
    let release: (() => void) | undefined
    const consent = ref(false)
    const trigger = useScriptTriggerConsent({
      consent,
      postConsentTrigger: (fn: () => void) => {
        release = fn
      },
    })

    consent.value = true
    await nextTick()
    expect(release).toBeTypeOf('function')

    consent.value = false
    release!()

    expect(await getPromiseState(trigger)).toBe('pending')
  })

  it('restarts the post trigger when consent is granted again in the same tick', async () => {
    const releases: Array<() => void> = []
    const trigger = useScriptTriggerConsent({
      postConsentTrigger: (fn: () => void) => {
        releases.push(fn)
      },
    })

    trigger.accept()
    await nextTick()
    trigger.revoke()
    releases[0]!()
    trigger.accept()
    await nextTick()

    expect(releases).toHaveLength(2)
    releases[1]!()
    expect(await getPromiseState(trigger)).toBe('fulfilled')
  })

  it('loads after consent is granted again', async () => {
    const gates: ReturnType<typeof deferred>[] = []
    const trigger = useScriptTriggerConsent({
      postConsentTrigger: () => {
        const gate = deferred()
        gates.push(gate)
        return gate.promise
      },
    })

    trigger.accept()
    await nextTick()
    trigger.revoke()
    await nextTick()
    gates[0]!.resolve()
    await gates[0]!.promise
    expect(await getPromiseState(trigger)).toBe('pending')

    trigger.accept()
    await nextTick()
    expect(gates).toHaveLength(2)
    gates[1]!.resolve()
    await gates[1]!.promise

    expect(await getPromiseState(trigger)).toBe('fulfilled')
  })
})
