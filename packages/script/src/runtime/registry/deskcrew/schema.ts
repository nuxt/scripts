import { literal, minLength, object, optional, pipe, string, union } from 'valibot'

export const DeskCrewOptions = object({
  /**
   * The DeskCrew public widget key, for example `pub_xxxxxxxx`.
   * Rendered as the `data-key` attribute. Find it in the DeskCrew dashboard under Install.
   * @see https://deskcrew.io/integrations/nuxt
   */
  // minLength(1) rather than a bare string(): envDefaults resolves an unset key to '',
  // which would validate happily and render data-key="" onto the tag, booting a keyless
  // widget that silently talks to no workspace. Failing loudly in dev is the point.
  widgetKey: pipe(string(), minLength(1)),
  /**
   * The workspace board slug, lowercase letters, numbers and dashes only.
   * Rendered as the `data-board` attribute. Required for the help centre, changelog and
   * embedded portal surfaces; the chat launcher works without it.
   */
  board: optional(string()),
  /**
   * Accent colour as a 6 digit hex value, for example `#4f46e5`.
   * Rendered as the `data-color` attribute. Overrides the accent configured on the workspace.
   */
  color: optional(string()),
  /**
   * Which side of the viewport the launcher sits on.
   * Rendered as the `data-position` attribute.
   * @default 'right'
   */
  position: optional(union([literal('left'), literal('right')])),
  /**
   * Greeting text shown in the widget header, overriding the workspace default.
   * Rendered as the `data-greeting` attribute.
   */
  greeting: optional(string()),
  /**
   * Render the workspace logo in the launcher bubble instead of the default icon.
   * Rendered as the `data-launcher` attribute.
   */
  launcher: optional(literal('logo')),
})
