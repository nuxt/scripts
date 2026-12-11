/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { effectScope, ref } from 'vue'
import { useScriptTriggerElement } from '../../packages/script/src/runtime/composables/useScriptTriggerElement'

function getPromiseState(promise: Promise<unknown>) {
  const pending = {}
  return Promise.race([promise, pending])
    .then(value => value === pending
      ? 'pending'
      : { fulfilled: value }, (error: Error) => `rejected: ${error.message}`)
}

describe('useScriptTriggerElement without a document', () => {
  it('returns a pending trigger for an event trigger with no element', async () => {
    expect(typeof document).toBe('undefined')

    const trigger = useScriptTriggerElement({ trigger: 'mousedown' })

    expect(trigger).not.toBe('onNuxtReady')
    expect(await getPromiseState(trigger as Promise<boolean>)).toBe('pending')
  })

  it.each([
    [
      'an element ref',
      () => ({
        el: ref<HTMLElement>(),
      }),
    ],
    [
      'no element',
      () => ({}),
    ],
  ])('resolves to false when the scope is disposed with %s', async (_, options) => {
    const scope = effectScope()
    const trigger = scope.run(() => useScriptTriggerElement({
      trigger: 'mousedown',
      ...options(),
    }))!

    expect(await getPromiseState(trigger as Promise<boolean>)).toBe('pending')
    scope.stop()
    expect(await getPromiseState(trigger as Promise<boolean>)).toEqual({ fulfilled: false })
  })
})
