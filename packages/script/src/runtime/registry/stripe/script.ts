import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { StripeOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: StripeOptions,
  label: 'Stripe',
  category: 'payments',
  logo,
  stats: {
    urls: ['https://js.stripe.com/v3/'],
    trackedData: ['transactions'],
  },
})
