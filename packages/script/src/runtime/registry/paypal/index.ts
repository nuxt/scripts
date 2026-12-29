import type { PayPalV6Namespace } from '@paypal/paypal-js/sdk-v6'
import type { RegistryScriptInput } from '#nuxt-scripts/types'
import { useExternalRegistryScript } from '../../utils'
import { PayPalOptions } from './schema'

export { PayPalOptions }

export interface PayPalApi {
  paypal: PayPalV6Namespace
}

declare global {
  // Declared inline rather than via `extends`: an `extends` clause on the global `Window`
  // surfaces as an unsuppressable TS2430 in consumer code when another package declares it (#852).
  interface Window {
    paypal: PayPalApi['paypal']
  }
}

export type PayPalInput = RegistryScriptInput<typeof PayPalOptions>

export function useScriptPayPal<T extends PayPalApi>(_options?: PayPalInput) {
  return useExternalRegistryScript<T, typeof PayPalOptions>('paypal', (options) => {
    if (options?.sandbox === undefined) {
      options.sandbox = import.meta.dev
    }

    return {
      scriptInput: {
        src: options.sandbox
          ? 'https://www.sandbox.paypal.com/web-sdk/v6/core'
          : 'https://www.paypal.com/web-sdk/v6/core',
      },
      schema: import.meta.dev ? PayPalOptions : undefined,
      scriptOptions: {
        use() {
          return {
            paypal: window.paypal,
          }
        },
      },
    }
  }, _options)
}
