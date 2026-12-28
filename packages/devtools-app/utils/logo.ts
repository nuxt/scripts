import { colorMode } from '~/composables/rpc'

type Logo = string | { light?: string, dark?: string } | null | undefined

/** Pick the logo variant that reads on the current DevTools colour mode. */
export function resolveLogo(logo: Logo): string {
  if (!logo)
    return ''
  if (typeof logo === 'string')
    return logo
  return (colorMode.value === 'dark' ? logo.dark || logo.light : logo.light || logo.dark) || ''
}
