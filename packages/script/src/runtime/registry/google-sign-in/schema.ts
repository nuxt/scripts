import { array, boolean, literal, object, optional, string, union } from 'valibot'

export const GoogleSignInOptions = object({
  /**
   * Your Google API client ID.
   * @example 'XXXXXXXXXXXX-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX.apps.googleusercontent.com'
   * @see https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
   */
  clientId: string(),
  /**
   * Auto-select credentials when only one Google account is available.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#auto_select
   */
  autoSelect: optional(boolean()),
  /**
   * The context text for the One Tap prompt.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#context
   */
  context: optional(union([literal('signin'), literal('signup'), literal('use')])),
  /**
   * Enable FedCM (Federated Credential Management) API support. Mandatory from August 2025.
   * @see https://developers.google.com/identity/gsi/web/guides/fedcm-migration
   */
  useFedcmForPrompt: optional(boolean()),
  /**
   * Cancel the One Tap prompt if the user clicks outside.
   * @default true
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#cancel_on_tap_outside
   */
  cancelOnTapOutside: optional(boolean()),
  /**
   * The UX mode for the sign-in flow.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#ux_mode
   */
  uxMode: optional(union([literal('popup'), literal('redirect')])),
  /**
   * The URI to redirect to after sign-in when using redirect UX mode.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#login_uri
   */
  loginUri: optional(string()),
  /**
   * Enable Intelligent Tracking Prevention (ITP) support for Safari.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#itp_support
   */
  itpSupport: optional(boolean()),
  /**
   * Allowed parent origin(s) for iframe embedding.
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#allowed_parent_origin
   */
  allowedParentOrigin: optional(union([string(), array(string())])),
  /**
   * Restrict sign-in to a specific Google Workspace hosted domain.
   * @example 'example.com'
   * @see https://developers.google.com/identity/gsi/web/reference/js-reference#hd
   */
  hd: optional(string()),
})
