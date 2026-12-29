import type { ScriptDefinition } from '../definition'
import logo from './logo.ts'
import { GoogleSignInOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GoogleSignInOptions,
  label: 'Google Sign-In',
  src: 'https://accounts.google.com/gsi/client',
  envDefaults: { clientId: '' },
  category: 'utility',
  logo,
  stats: {
    urls: ['https://accounts.google.com/gsi/client'],
    trackedData: ['user-identity'],
  },
})
