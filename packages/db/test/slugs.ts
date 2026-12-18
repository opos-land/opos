// The prefix of the tenants this suite makes, which its global setup frees once they are retired.
// Kept apart from db.ts, which connects as soon as it is imported.
export const SLUG_PREFIX = 'tenant'
