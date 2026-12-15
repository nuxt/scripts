import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useScriptTriggerConsent } from '../../packages/script/src/runtime/composables/useScriptTriggerConsent'
import { getConsentLoadTrigger } from '../../packages/script/src/runtime/utils/consent-trigger'

vi.mock('nuxt/app', () => ({
  onNuxtReady: (callback: () => void) => callback(),
  requestIdleCallback: (callback: () => void) => callback(),
  tryUseNuxtApp: () => null,
}))

async function getPromiseState(promise: Promise<unknown>) {
  // Let queued microtasks settle before reading the state.
  await new Promise(resolve => setTimeout(resolve, 0))
  const pending = {}
  return Promise.race([promise, pending])
    .then(value => value === pending
      ? 'pending'
      : 'fulfilled')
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

  it('does not load when consent is accepted and revoked in the same tick', async () => {
    const trigger = useScriptTriggerConsent()

    trigger.accept()
    trigger.revoke()

    expect(await getPromiseState(trigger)).toBe('pending')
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
  it('waits for the post trigger of the latest grant', async () => {
    const gates: ReturnType<typeof deferred>[] = []
    const trigger = useScriptTriggerConsent({
      postConsentTrigger: () => {
        const gate = deferred()
        gates.push(gate)
        return gate.promise
      },
    })

    trigger.accept()
    trigger.revoke()
    trigger.accept()
    gates[0]!.resolve()
    await gates[0]!.promise
    expect(await getPromiseState(trigger)).toBe('pending')

    gates[1]!.resolve()
    await gates[1]!.promise
    expect(await getPromiseState(trigger)).toBe('fulfilled')
  })
  it('keeps a load queued when another registration of the same load is cleaned up', async () => {
    const trigger = useScriptTriggerConsent()
    const onLoad = getConsentLoadTrigger(trigger)!
    const load = vi.fn()

    const cleanupFirst = onLoad(load)
    onLoad(load)
    cleanupFirst()
    trigger.accept()

    expect(await getPromiseState(trigger)).toBe('fulfilled')
    expect(load).toHaveBeenCalledOnce()
  })
})
