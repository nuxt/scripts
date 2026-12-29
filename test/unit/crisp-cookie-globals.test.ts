/**
 * @vitest-environment happy-dom
 */
import { afterEach, expect, it, vi } from 'vitest'
import { useScriptCrisp } from '../../packages/script/src/runtime/registry/crisp'

const mocks = vi.hoisted(() => ({ definition: undefined as any }))

vi.mock('../../packages/script/src/runtime/utils', () => ({
  useExternalRegistryScript: (_key: string, factory: (options: any) => any, options: any) => {
    mocks.definition = factory(options)
    return {}
  },
}))

afterEach(() => {
  delete (window as any).CRISP_COOKIE_DOMAIN
  delete (window as any).CRISP_COOKIE_EXPIRE
})

// Crisp's l.js reads CRISP_COOKIE_DOMAIN and CRISP_COOKIE_EXPIRE.
// https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/cookie-policies/
it('sets the cookie globals that the Crisp loader reads', () => {
  useScriptCrisp({ id: 'website-id', cookieDomain: 'example.com', cookieExpiry: 3600 })
  mocks.definition.clientInit()

  expect(window.CRISP_COOKIE_DOMAIN).toBe('example.com')
  expect(window.CRISP_COOKIE_EXPIRE).toBe(3600)
})
