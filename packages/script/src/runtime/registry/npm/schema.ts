import { literal, object, optional, string, union } from 'valibot'

export const NpmOptions = object({
  /**
   * The npm package name to load.
   * @example 'lodash'
   */
  packageName: string(),
  /**
   * The specific file path within the package to load.
   * @example '/dist/lodash.min.js'
   */
  file: optional(string()),
  /**
   * The package version to load.
   * @default 'latest'
   */
  version: optional(string()),
  /**
   * The CDN provider to use for loading the package.
   * @default 'unpkg'
   * @see https://unpkg.com
   * @see https://www.jsdelivr.com
   * @see https://cdnjs.com
   */
  provider: optional(union([literal('jsdelivr'), literal('cdnjs'), literal('unpkg')])),
})
