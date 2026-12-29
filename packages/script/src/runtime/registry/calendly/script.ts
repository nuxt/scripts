import type { ScriptDefinition } from '../definition'
import { PRIVACY_IP_ONLY } from '../definition.ts'
import logo from './logo.ts'
import { CalendlyOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: CalendlyOptions,
  label: 'Calendly',
  src: 'https://assets.calendly.com/assets/external/widget.js',
  category: 'utility',
  bundle: true,
  proxy: {
    // Booking iframes load from calendly.com directly (vendor-hosted) and
    // are intentionally not proxied. Only the widget script + assets are.
    domains: ['assets.calendly.com'],
    privacy: { ...PRIVACY_IP_ONLY },
  },
  partytown: { forwards: ['Calendly.initInlineWidget', 'Calendly.initPopupWidget', 'Calendly.initBadgeWidget'] },
  logo,
  stats: {
    urls: ['https://assets.calendly.com/assets/external/widget.js'],
    trackedData: [],
  },
})
