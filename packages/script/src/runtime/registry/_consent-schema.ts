import { array, literal, number, object, optional, string, union } from 'valibot'

// Shared GCMv2 consent category value.
export const consentCategoryValue = union([literal('granted'), literal('denied')])

// Shared GCMv2 consent state (+ GA-only control fields). Lenient at schema-parse
// time (extra keys pass through); the runtime `consent.*` API rebuilds a strict
// variant from these entries so typos surface as a `consola` warning without
// breaking the dev schema check.
export const gcmConsentState = object({
  ad_storage: optional(consentCategoryValue),
  ad_user_data: optional(consentCategoryValue),
  ad_personalization: optional(consentCategoryValue),
  analytics_storage: optional(consentCategoryValue),
  functionality_storage: optional(consentCategoryValue),
  personalization_storage: optional(consentCategoryValue),
  security_storage: optional(consentCategoryValue),
  wait_for_update: optional(number()),
  region: optional(array(string())),
})
