import { any, array, boolean, object, optional, record, string } from 'valibot'

export const PlausibleAnalyticsOptionsSchema = object({
  scriptId: string(),
  customProperties: optional(record(string(), any())),
  endpoint: optional(string()),
  fileDownloads: optional(object({
    fileExtensions: optional(array(string())),
  })),
  hashBasedRouting: optional(boolean()),
  autoCapturePageviews: optional(boolean()),
  captureOnLocalhost: optional(boolean()),
  trackForms: optional(boolean()),
})
