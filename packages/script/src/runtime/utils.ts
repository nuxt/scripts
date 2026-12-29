import type { UseScriptInput } from '@unhead/vue'
import type { GenericSchema, InferInput, ObjectSchema, UnionSchema, ValiError } from 'valibot'
import type {
  EmptyOptionsSchema,
  InferIfSchema,
  NuxtUseScriptOptions,
  RegistryScriptInput,
  RegistryScriptKey,
  ScriptRegistry,
  UseFunctionType,
  UseScriptContext,
} from '#nuxt-scripts/types'
import type { GcmConsentContract } from './registry/_gcm-consent'
import { defu } from 'defu'
import { createError, useNuxtApp, useRuntimeConfig } from 'nuxt/app'
import { parseQuery, parseURL, withQuery } from 'ufo'
import { parse } from 'valibot'
import { resolveScriptKey, useScript } from './composables/useScript'
import { createNpmScriptApiState } from './npm-script-api-state'
import { createNpmScriptProxy } from './npm-script-proxy'
import { attachGcmConsent } from './registry/_gcm-consent'

// Dev-only: stack trace parsing for component location detection (only referenced inside import.meta.dev)
const URL_MATCH_RE = /https?:\/\/[^/]+\/_nuxt\/(.+\.vue)(?:\?[^)]*)?:(\d+):(\d+)/
const URL_PAREN_MATCH_RE = /\(https?:\/\/[^/]+\/_nuxt\/(.+\.vue)(?:\?[^)]*)?:(\d+):(\d+)\)/
const VUE_MATCH_RE = /([^/\s]+\.vue):(\d+):(\d+)/
const CLEAN_CALLER_RE = /^\s*at\s+/
const NPM_SCRIPT_PROXY_DECORATED = Symbol('nuxt-scripts:npm-proxy-decorated')

export type MaybePromise<T> = Promise<T> | T

function validateScriptInputSchema<T extends GenericSchema>(schema: T, options?: InferInput<T>) {
  if (import.meta.dev) {
    try {
      parse(schema, options)
    }
    catch (_e) {
      return _e as ValiError<any>
    }
  }
  return null
}

type OptionsFn<O> = (options: InferIfSchema<O>, ctx: { scriptInput?: UseScriptInput & { src?: string } }) => ({
  scriptInput?: UseScriptInput
  scriptOptions?: NuxtUseScriptOptions
  schema?: O extends ObjectSchema<any, any> | UnionSchema<any, any> ? O : undefined
  clientInit?: (ctx?: { signal: AbortSignal }) => any | Promise<any>
  scriptMode?: 'external' | 'npm'
  /**
   * Opt-in: this script consumes GCMv2 Consent Mode. `useRegistryScript` auto-attaches
   * a `consent: { default, update }` API + dev validation against the canonical schema.
   */
  gcmConsent?: GcmConsentContract
})

function resolveClientUse(use?: NuxtUseScriptOptions['use']): NuxtUseScriptOptions['use'] | undefined {
  if (!import.meta.client && use) {
    return (() => undefined) as typeof use
  }
  return use
}

export function scriptRuntimeConfig<T extends RegistryScriptKey>(key: T): ScriptRegistry[T] {
  return ((useRuntimeConfig().public.scripts || {}) as ScriptRegistry)[key]
}

export function scriptProxyEndpoint(key: string, options?: NuxtUseScriptOptions): string | undefined {
  const config = useRuntimeConfig().public['nuxt-scripts'] as {
    defaultScriptOptions?: NuxtUseScriptOptions
    proxyEndpoints?: Record<string, string>
  } | undefined
  if ((options?.proxy ?? config?.defaultScriptOptions?.proxy) === false)
    return
  return config?.proxyEndpoints?.[key]
}

export function scriptsPrefix(): string {
  return (useRuntimeConfig().public['nuxt-scripts'] as any)?.prefix || '/_scripts'
}

export function requireRegistryEndpoint(componentName: string, registryKey: string): void {
  const endpoints = (useRuntimeConfig().public['nuxt-scripts'] as any)?.endpoints
  if (!endpoints?.[registryKey]) {
    throw createError({
      message: endpoints?.[registryKey] === false
        ? `${componentName} needs the \`${registryKey}\` server endpoint, which is not registered without Nitro. Pass an \`apiEndpoint\` prop to use your own.`
        : `${componentName} requires \`scripts.registry.${registryKey}\` to be enabled in nuxt.config`,
      fatal: import.meta.dev,
    })
  }
}

type ScriptApi = Record<string | symbol, any>
type RegistryResult<T extends ScriptApi> = UseScriptContext<UseFunctionType<NuxtUseScriptOptions<T>, T>>
type RegistryArgs<O> = [registryKey: keyof ScriptRegistry | string, optionsFn: OptionsFn<O>, userOptions?: RegistryScriptInput<O>, instanceKey?: string]
type RegistryContext<T extends ScriptApi, O> = ReturnType<typeof prepareRegistryScript<T, O>>

// Community integrations can select a loader at runtime. Built-ins import their
// loader directly so bundlers can drop unused SDK and consent helpers.
export function useRegistryScript<T extends ScriptApi, O = EmptyOptionsSchema>(...args: RegistryArgs<O>): RegistryResult<T> {
  const context = prepareRegistryScript<T, O>(...args)
  if (context.options.scriptMode === 'npm')
    return registerNpmScript(context)
  return registerWithGoogleConsent(context)
}

export function useExternalRegistryScript<T extends ScriptApi, O = EmptyOptionsSchema>(...args: RegistryArgs<O>): RegistryResult<T> {
  return registerExternalScript(prepareRegistryScript<T, O>(...args))
}

export function useNpmRegistryScript<T extends ScriptApi, O = EmptyOptionsSchema>(...args: RegistryArgs<O>): RegistryResult<T> {
  return registerNpmScript(prepareRegistryScript<T, O>(...args))
}

export function useGoogleRegistryScript<T extends ScriptApi, O = EmptyOptionsSchema>(...args: RegistryArgs<O>): RegistryResult<T> {
  return registerWithGoogleConsent(prepareRegistryScript<T, O>(...args))
}

function prepareRegistryScript<T extends ScriptApi, O>(...[registryKey, optionsFn, _userOptions, instanceKey]: RegistryArgs<O>) {
  // A named instance can have its own config and script ID. DevTools always
  // looks up the integration using the original registry key.
  const scriptKey = instanceKey || registryKey
  const scriptConfig = scriptRuntimeConfig(scriptKey as RegistryScriptKey)
  const userOptions = defu(_userOptions || {}, typeof scriptConfig === 'object' ? scriptConfig : {})
  const options = optionsFn(userOptions as InferIfSchema<O>, { scriptInput: userOptions.scriptInput as UseScriptInput & { src?: string } })

  function registerScript(input: UseScriptInput, scriptOptions: NuxtUseScriptOptions<T>) {
    const key = resolveScriptKey(typeof input === 'string' ? { src: input } : input)
    // Registry defaults also stay passive when a caller reuses an existing resource.
    if (_userOptions?.scriptOptions?.trigger === undefined && useNuxtApp().$scripts?.[key])
      scriptOptions = { ...scriptOptions, trigger: 'manual' }
    if (import.meta.dev) {
      // Capture where the component was loaded from
      const error = new Error('Stack trace for component location')
      const stack = error.stack?.split('\n')
      const callerLine = stack?.find(line =>
        line.includes('.vue')
        && !line.includes('node_modules'),
      )

      let loadedFrom = 'unknown'
      if (callerLine) {
        // Extract URL pattern like "https://localhost:3000/_nuxt/pages/features/custom-registry.vue?t=1758609859248:14:31"
        // Handle both with and without query parameters
        const urlMatch = callerLine.match(URL_MATCH_RE)
          || callerLine.match(URL_PAREN_MATCH_RE)

        if (urlMatch) {
          const [, filePath, line, column] = urlMatch
          loadedFrom = `./${filePath}:${line}:${column}`
        }
        else {
          // Try to extract any .vue file path with line:column
          const vueMatch = callerLine.match(VUE_MATCH_RE)
          if (vueMatch) {
            const [, fileName, line, column] = vueMatch
            loadedFrom = `./${fileName}:${line}:${column}`
          }
          else {
            // Fallback to original cleaning
            loadedFrom = callerLine.trim().replace(CLEAN_CALLER_RE, '')
          }
        }
      }

      // Extract known domains for this script from devtools runtime config
      const devtoolsConfig = useRuntimeConfig().public['nuxt-scripts-devtools'] as any
      const registryDomains = devtoolsConfig?.scripts?.find((s: any) => s.registryKey === registryKey)?.domains as string[] | undefined
      scriptOptions.devtools = defu(scriptOptions.devtools, { registryKey, loadedFrom, domains: registryDomains }) as NonNullable<NuxtUseScriptOptions['devtools']>
      if (options.schema && 'entries' in options.schema) {
        const registryMeta: Record<string, string> = {}
        for (const k in options.schema.entries) {
          if (options.schema.entries[k]?.type !== 'optional') {
            registryMeta[k] = String(userOptions[k as any as keyof typeof userOptions])
          }
        }
        scriptOptions.devtools!.registryMeta = registryMeta
      }
    }
    return useScript<T>(input, scriptOptions)
  }

  return { scriptKey, scriptConfig, userOptions, options, registerScript }
}

function registerWithGoogleConsent<T extends ScriptApi, O>(context: RegistryContext<T, O>): RegistryResult<T> {
  const instance = registerExternalScript(context)
  if (import.meta.client && context.options.gcmConsent)
    attachGcmConsent(instance as any, context.options.gcmConsent, String(context.scriptKey))
  return instance
}

function registerNpmScript<T extends ScriptApi, O>(context: RegistryContext<T, O>): RegistryResult<T> {
  const { scriptKey, userOptions, options, registerScript } = context
  const scriptOptions = { ...userOptions.scriptOptions, ...options.scriptOptions } as NuxtUseScriptOptions<T>
  const resolveApi = scriptOptions.use
  const clientUse = resolveClientUse(resolveApi)
  delete scriptOptions.use
  if (typeof scriptOptions.trigger === 'undefined')
    scriptOptions.trigger = 'client'

  const apiState = createNpmScriptApiState(clientUse as (() => T | undefined) | undefined)
  const instance = registerScript({
    key: String(scriptKey),
    async loader({ signal }: { signal: AbortSignal }) {
      const initialized = await options.clientInit?.({ signal })
      if (signal.aborted)
        throw signal.reason || new Error(`Loading ${String(scriptKey)} was aborted`)
      return apiState.load(resolveApi as (() => T | Promise<T> | undefined) | undefined, initialized as T | undefined)
    },
  } as any, scriptOptions) as RegistryResult<T>

  const sharedInstance = ((instance as any).script || instance) as UseScriptContext<T> & {
    [NPM_SCRIPT_PROXY_DECORATED]?: boolean
  }
  if (!sharedInstance[NPM_SCRIPT_PROXY_DECORATED]) {
    sharedInstance.proxy = createNpmScriptProxy(sharedInstance.proxy, apiState.current)
    Object.defineProperty(sharedInstance, NPM_SCRIPT_PROXY_DECORATED, { value: true })
  }
  return instance
}

function registerExternalScript<T extends ScriptApi, O>(context: RegistryContext<T, O>): RegistryResult<T> {
  const { scriptKey, scriptConfig, userOptions, options, registerScript } = context
  let finalScriptInput = options.scriptInput

  // If user provided a custom src and the options function returned a src with query params,
  // extract those query params and apply them to the user's custom src
  const userSrc = (userOptions.scriptInput as any)?.src
  const optionsSrc = (options.scriptInput as any)?.src

  if (userSrc && optionsSrc && typeof optionsSrc === 'string' && typeof userSrc === 'string') {
    const defaultUrl = parseURL(optionsSrc)
    const customUrl = parseURL(userSrc)

    // Merge query params: user params override default params
    const defaultQuery = parseQuery(defaultUrl.search || '')
    const customQuery = parseQuery(customUrl.search || '')
    const mergedQuery = { ...defaultQuery, ...customQuery }

    // Build the final URL with the custom base and merged query params
    const baseUrl = customUrl.href?.split('?')[0] || userSrc

    finalScriptInput = {
      ...((options.scriptInput as object) || {}),
      src: withQuery(baseUrl, mergedQuery),
    }
  }

  const scriptInput = defu(finalScriptInput as any, userOptions.scriptInput as any, { key: scriptKey }) as any as UseScriptInput
  const scriptOptions = { ...userOptions?.scriptOptions, ...options.scriptOptions }
  if (scriptOptions.use) {
    scriptOptions.use = resolveClientUse(scriptOptions.use as NuxtUseScriptOptions['use']) as typeof scriptOptions.use
  }
  const init = scriptOptions.beforeInit

  if (import.meta.dev) {
    // A URL injected by the bundler still needs validation.
    const bundledSrc = '_bundledSrc' in userOptions ? userOptions._bundledSrc : undefined
    const configuredSrc = typeof scriptConfig === 'object' && scriptConfig?.scriptInput?.src
    const hasCustomSrc = userSrc && (userSrc !== bundledSrc || configuredSrc)
    scriptOptions._validate = () => {
      if (!hasCustomSrc && !scriptOptions.skipValidation && options.schema) {
        return validateScriptInputSchema(options.schema, userOptions)
      }
    }
  }
  // wrap beforeInit to add validation
  scriptOptions.beforeInit = () => {
    // avoid clearing the user beforeInit
    init?.()
    if (import.meta.client) {
      // validate input in dev
      options.clientInit?.()
    }
  }
  return registerScript(scriptInput, scriptOptions as NuxtUseScriptOptions<T>)
}
