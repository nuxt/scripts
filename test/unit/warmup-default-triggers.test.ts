import { createHead, renderSSRHead } from '@unhead/vue/server'
import { describe, expect, it, vi } from 'vitest'
import { useScript } from '../../packages/script/src/runtime/composables/useScript'
import { useScriptTriggerConsent } from '../../packages/script/src/runtime/composables/useScriptTriggerConsent'

const mocks = vi.hoisted(() => ({
  app: {
    $scripts: {} as Record<string, any>,
    _scripts: {} as Record<string, any>,
    payload: {},
    hooks: {
      hook: () => () => {},
      callHook: () => {},
    },
  },
}))

vi.mock('nuxt/app', () => ({
  injectHead: () => undefined,
  onNuxtReady: () => {},
  requestIdleCallback: () => {},
  tryUseNuxtApp: () => mocks.app,
  useHead: () => {},
  useNuxtApp: () => mocks.app,
  useRuntimeConfig: () => ({
    public: {
      'nuxt-scripts': {
        defaultScriptOptions: { warmupStrategy: 'preconnect' },
      },
      'nuxt-scripts-devtools': {},
    },
  }),
}))

vi.mock('#build/nuxt-scripts-trigger-resolver', () => ({
  resolveTrigger: vi.fn(),
}))

async function renderWarmup(src: string, options: Record<string, any>) {
  mocks.app.$scripts = {}
  const head = createHead({ disableDefaults: true })
  const script = useScript({ src }, { ...options, head } as any)
  const { headTags } = await renderSSRHead(head)
  script.remove()
  return headTags
}

describe('global defaultScriptOptions.warmupStrategy', () => {
  it('does not warm up a consent-gated script', async () => {
    const html = await renderWarmup('https://consent.example.com/sdk.js', {
      trigger: useScriptTriggerConsent(),
    })
    expect(html).not.toContain('consent.example.com')
  })

  it('does not warm up a manual script', async () => {
    const html = await renderWarmup('https://manual.example.com/sdk.js', {
      trigger: 'manual',
    })
    expect(html).not.toContain('manual.example.com')
  })

  it('keeps an explicit per-call warmupStrategy on a consent-gated script', async () => {
    const html = await renderWarmup('https://explicit.example.com/sdk.js', {
      trigger: useScriptTriggerConsent(),
      warmupStrategy: 'preconnect',
    })
    expect(html).toContain('rel="preconnect"')
    expect(html).toContain('href="https://explicit.example.com"')
  })

  it('keeps the global warmup for other promise triggers', async () => {
    const html = await renderWarmup('https://idle.example.com/sdk.js', {
      trigger: new Promise<void>(() => {}),
    })
    expect(html).toContain('rel="preconnect"')
    expect(html).toContain('href="https://idle.example.com"')
  })
})
