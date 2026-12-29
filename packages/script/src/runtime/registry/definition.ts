import type { ProxyPrivacy } from '../server/utils/privacy'
import type { RegistryScript } from '../types'

// Privacy presets
export const PRIVACY_NONE: ProxyPrivacy = { ip: false, userAgent: false, language: false, screen: false, timezone: false, hardware: false }
export const PRIVACY_FULL: ProxyPrivacy = { ip: true, userAgent: true, language: true, screen: true, timezone: true, hardware: true }
export const PRIVACY_HEATMAP: ProxyPrivacy = { ip: true, userAgent: false, language: true, screen: false, timezone: false, hardware: true }
export const PRIVACY_IP_ONLY: ProxyPrivacy = { ip: true, userAgent: false, language: false, screen: false, timezone: false, hardware: false }

export type TrackedDataType
  = | 'page-views' | 'events' | 'conversions' | 'user-identity'
    | 'session-replay' | 'heatmaps' | 'clicks' | 'scrolls'
    | 'retargeting' | 'audiences' | 'form-submissions'
    | 'video-engagement' | 'transactions' | 'errors'
    | 'tag-injection' | 'ab-testing' | 'performance-timings'

export interface ScriptMeta {
  /** Canonical script URL(s) to fetch for size measurement */
  urls: string[]
  /** Types of data this script tracks/collects */
  trackedData: TrackedDataType[]
  /** Test ID for scripts that need an external ID to fully initialize (pixel ID, site ID, etc.) */
  testId?: string | number
}

export interface ScriptDefinition extends Omit<RegistryScript, 'registryKey' | 'import'> {
  label: string
  category: string
  logo: NonNullable<RegistryScript['logo']>
  stats: ScriptMeta
}
