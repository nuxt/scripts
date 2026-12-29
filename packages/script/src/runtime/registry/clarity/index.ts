import type { RegistryScriptInput, UseScriptContext } from '#nuxt-scripts/types'
import { useExternalRegistryScript } from '../../utils'
import { ClarityOptions } from './schema'

export { ClarityOptions }

type ClarityFunctions = ((fn: 'start', options?: { content?: boolean, cookies?: string[], dob?: number, expire?: number, projectId?: string, upload?: string }) => void)
  & ((fn: 'identify', id: string, session?: string, page?: string, userHint?: string) => Promise<{
    id: string
    session: string
    page: string
    userHint: string
  }>)
  & ((fn: 'consent', enabled?: boolean | Record<string, string>) => void)
  & ((fn: 'set', key: string, value: string | string[]) => void)
  & ((fn: 'event', value: string) => void)
  & ((fn: 'upgrade', upgradeReason: string) => void)
  & ((fn: (string & {}), ...args: any[]) => void)

export interface ClarityApi {
  clarity: ClarityFunctions & {
    q: any[]
    v: string
  }
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    clarity: ClarityApi['clarity']
  }
}

export type ClarityInput = RegistryScriptInput<typeof ClarityOptions>

export interface ClarityConsent {
  /** Call `clarity('consent', value)` with either a boolean (default) or Clarity's advanced vector. */
  set: (value: boolean | Record<string, string>) => void
}

// Consent API V1 grants both storage types for any truthy value, so object vectors must use V2.
// A missing value stays on V1, which grants by default; V2 denies by default.
// https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2
function sendConsent(api: ClarityApi, value: boolean | Record<string, string>) {
  if (value !== null && typeof value === 'object')
    api.clarity('consentv2', value)
  else
    api.clarity('consent', value)
}

export function useScriptClarity<T extends ClarityApi>(
  _options?: ClarityInput,
): UseScriptContext<T, ClarityConsent> {
  const instance = useExternalRegistryScript<T, typeof ClarityOptions>('clarity', options => ({
    scriptInput: {
      src: `https://www.clarity.ms/tag/${options.id}`,
    },
    schema: import.meta.dev ? ClarityOptions : undefined,
    scriptOptions: {
      use() {
        return {
          // @ts-expect-error untyped
          clarity: Object.assign(function (...params) {
            const clarity = window.clarity
            // @ts-expect-error untyped
            return clarity.apply(this, params)
          }, window.clarity),
        }
      },
    },
    clientInit: import.meta.server
      ? undefined
      : () => {
          window.clarity = window.clarity || function (...params: any[]) {
            (window.clarity.q = window.clarity.q || []).push(params)
          }
          if (options?.defaultConsent !== undefined)
            sendConsent(window, options.defaultConsent)
        },
  }), _options) as UseScriptContext<T, ClarityConsent>

  if (import.meta.client && !instance.consent) {
    instance.consent = {
      set: (value: boolean | Record<string, string>) => {
        sendConsent(instance.proxy as unknown as ClarityApi, value)
      },
    }
  }
  return instance
}
