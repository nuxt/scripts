import type { ScriptMeta } from './runtime/registry/definition'
import type { BuiltInRegistryScriptKey } from './runtime/types'
import { builtins } from './runtime/registry.generated.ts'

export type { ScriptMeta, TrackedDataType } from './runtime/registry/definition'

export const scriptMeta = Object.fromEntries(
  builtins.map(({ key, create }) => [key, create().stats]),
) as Record<BuiltInRegistryScriptKey, ScriptMeta>
