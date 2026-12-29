import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { GoogleRecaptchaOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GoogleRecaptchaOptions,
  label: 'Google reCAPTCHA',
  envDefaults: { siteKey: '' },
  category: 'utility',
  logo,
  stats: {
    urls: ['https://www.google.com/recaptcha/api.js'],
    trackedData: [],
  },
})
