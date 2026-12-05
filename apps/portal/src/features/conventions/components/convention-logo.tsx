import { type Logo, type LogoVariant } from '@opos/contract'
import { cn } from 'cn'
import { env } from '../../../shared/config/env'
import { logoBox, logoUrl } from '../model/logo'

/** The sizes a page shows a logo in; the third is read by the preview of a shared link alone. */
type PageVariant = Exclude<LogoVariant, 'preview'>

/** The sides of the boxes a logo is shown in, in pixels: in a row of a list, and on a page. */
const SIDES = { small: 48, large: 160 } as const satisfies Record<PageVariant, number>

/**
 * A convention's logo; a convention with no logo shows none. It always stands beside words that
 * say whose it is, the convention's name or an edition's that holds it, so the picture itself adds
 * nothing to read.
 */
export function ConventionLogo({
  tenantSlug,
  logo,
  variant,
  className,
}: {
  tenantSlug: string
  logo: Logo | null
  variant: PageVariant
  className?: string
}) {
  if (!logo) return null
  return (
    <img
      src={logoUrl(env.VITE_API_URL, tenantSlug, logo, variant)}
      {...logoBox(logo, SIDES[variant])}
      alt=""
      loading="lazy"
      decoding="async"
      className={cn('shrink-0', className)}
    />
  )
}
