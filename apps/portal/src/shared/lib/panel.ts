import { env } from '../config/env'

/**
 * The URL of a page of the panel the portal was built with, by its path; its start page when
 * none is given.
 */
export const panelUrl = (path = '/', panel: string = env.VITE_PANEL_URL) =>
  `${panel.replace(/\/+$/, '')}${path}`
