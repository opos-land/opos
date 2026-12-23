/** The zone of a moment of the platform's own record, which names no tenant's: the browser's. */
export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
