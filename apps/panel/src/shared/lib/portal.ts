import { env } from '../config/env'

/**
 * The URL of a page of the portal the panel was built with, by its path
 * (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, N1).
 */
export const portalUrl = (path: string, portal: string = env.VITE_PORTAL_URL) =>
  `${portal.replace(/\/+$/, '')}${path}`
