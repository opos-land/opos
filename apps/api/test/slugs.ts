// The prefixes of the slugs the API tests give tenants, which the global setup frees once they are
// retired: tenantWithHead's, and those of a tenant the admin creates and of one the admin moves.
export const SLUG_PREFIXES = { tenant: 'api', created: 'new', moved: 'moved' } as const
