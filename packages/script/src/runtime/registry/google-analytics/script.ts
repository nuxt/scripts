import type { ScriptDefinition } from '../definition'
import { PRIVACY_HEATMAP } from '../definition.ts'
import logo from './logo.ts'
import { GoogleAnalyticsOptions } from './schema.ts'

export default (): ScriptDefinition => ({
  schema: GoogleAnalyticsOptions,
  label: 'Google Analytics',
  category: 'analytics',
  envDefaults: { id: '' },
  // gtag.js embeds the request's country and region for consent decisions.
  // Keep the loader remote so each browser receives its own region.
  proxy: {
    // The build rewrites static URLs like www.google.com/g/collect.
    // The wildcard covers ga-audiences requests to regional domains like www.google.co.jp.
    domains: ['www.google-analytics.com', 'region1.google-analytics.com', 'analytics.google.com', 'stats.g.doubleclick.net', 'pagead2.googlesyndication.com', 'www.googleadservices.com', 'googleads.g.doubleclick.net', 'www.google.com', 'www.google.*'],
    privacy: { ...PRIVACY_HEATMAP },
  },
  partytown: { forwards: ['dataLayer.push', 'gtag'] },
  logo,
  stats: {
    urls: ['https://www.googletagmanager.com/gtag/js?id=G-TR58L0EF8P'],
    trackedData: ['page-views', 'events', 'conversions', 'user-identity', 'audiences'],
  },
})
