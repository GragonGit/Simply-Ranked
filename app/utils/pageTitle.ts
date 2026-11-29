const APP_NAME = 'Simply Ranked'

/** The tab title: "Settings · Simply Ranked", or just the app name when a page sets none. */
export function pageTitle(title?: string | null) {
  // nuxt.config.ts uses the app name as the default title, so it mustn't get the suffix again.
  return title && title !== APP_NAME ? `${title} · ${APP_NAME}` : APP_NAME
}
