/**
 * The metadata key of a tenant route's requirement, in a file of its own: the decorators that set
 * it apply JwtAuthGuard, and the guard reads it.
 */
export const TENANT_REQUIREMENT = Symbol('TENANT_REQUIREMENT')
