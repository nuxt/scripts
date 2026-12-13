import { describe, expect, it, vi } from 'vitest'
import { watch } from 'vue'
import { useScript, useScriptTriggerConsent } from '#imports'

function settleTask() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function scriptTag(src: string) {
  return document.querySelector(`script[src="${src}"]`)
}

describe('useScript with a consent trigger', () => {
  it('loads once consent is accepted', async () => {
    const trigger = useScriptTriggerConsent()
    const script = useScript({ src: '/consent-accept.js' }, { trigger })

    trigger.accept()

    await vi.waitFor(() => expect(scriptTag('/consent-accept.js')).not.toBeNull())
    script.remove()
  })

  it('does not load when consent is revoked later in the same task', async () => {
    const trigger = useScriptTriggerConsent()
    const script = useScript({ src: '/consent-revoke-gap.js' }, { trigger })

    trigger.accept()
    await Promise.resolve()
    trigger.revoke()
    await settleTask()

    expect(script.status.value).toBe('awaitingLoad')
    expect(scriptTag('/consent-revoke-gap.js')).toBeNull()
    script.remove()
  })

  it('loads when consent is granted again after a revoke', async () => {
    const trigger = useScriptTriggerConsent()
    const script = useScript({ src: '/consent-regrant.js' }, { trigger })

    trigger.accept()
    await Promise.resolve()
    trigger.revoke()
    await settleTask()
    expect(script.status.value).toBe('awaitingLoad')

    trigger.accept()

    await vi.waitFor(() => expect(scriptTag('/consent-regrant.js')).not.toBeNull())
    script.remove()
  })
  it('checks consent in the same step as the load', async () => {
    const trigger = useScriptTriggerConsent()
    const script = useScript({ src: '/consent-load-step.js' }, { trigger })
    const consentAtLoad: boolean[] = []
    watch(script.status, (status) => {
      if (status === 'loading')
        consentAtLoad.push(trigger.consented.value)
    }, { flush: 'sync' })
    // Revoke as soon as the gate opens, before a promise-based load step could run.
    trigger.then(() => trigger.revoke())

    trigger.accept()
    await settleTask()
    await settleTask()

    expect(consentAtLoad).toEqual([true])
    script.remove()
  })
  it('does not load the next script when the first load revokes consent', async () => {
    const trigger = useScriptTriggerConsent()
    const first = useScript({ src: '/consent-shared-first.js' }, { trigger })
    const second = useScript({ src: '/consent-shared-second.js' }, { trigger })
    const stop = watch(first.status, (status) => {
      if (status === 'loading')
        trigger.revoke()
    }, { flush: 'sync' })

    trigger.accept()
    await settleTask()
    stop()

    expect(first.status.value).toBe('loading')
    expect(second.status.value).toBe('awaitingLoad')

    trigger.accept()

    await vi.waitFor(() => expect(scriptTag('/consent-shared-second.js')).not.toBeNull())
    first.remove()
    second.remove()
  })
})
