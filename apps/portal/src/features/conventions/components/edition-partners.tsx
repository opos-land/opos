import { Trans } from '@lingui/react/macro'
import { type PartnerSize, type PublicPartnerSection } from '@opos/contract'
import { cn } from 'cn'
import { env } from '../../../shared/config/env'
import { usePictureUrls } from '../../preview'
import { bySize, LOGO_PLACE, partnerLogoUrl } from '../model/partners'
import { EditionBlock } from './edition-block'

type Shown = PublicPartnerSection['partners'][number]

/** The space around a logo in its box, in CSS pixels, and between the boxes of a size. */
const PADDING: Record<PartnerSize, number> = { large: 20, medium: 16, small: 10 }
const GAP: Record<PartnerSize, string> = {
  large: 'gap-4 sm:gap-5',
  medium: 'gap-3 sm:gap-4',
  small: 'gap-2.5 sm:gap-3',
}

/** The width of the box of a size: its logo's place, the space around it and the border. */
const boxWidth = (size: PartnerSize) => LOGO_PLACE[size].width + 2 * PADDING[size] + 2

/**
 * The partners of an edition at the end of its page (docs/specs/0018-edition-partners.md, D1-D5):
 * each section under its name, its large partners first, the medium ones under them and the small
 * ones last. A partner stands by its logo, its name read for the logo, or by its name where it has
 * none; a large or medium one says its description under it. A partner with a link leads to its
 * site in a new tab; nothing is fetched from that site. An edition that shows no partner has no
 * such part.
 */
export function EditionPartners({
  tenantSlug,
  sections,
}: {
  tenantSlug: string
  sections: PublicPartnerSection[]
}) {
  if (sections.length === 0) return null
  return (
    <EditionBlock title={<Trans>Partners of the edition</Trans>}>
      <div className="flex flex-col gap-8">
        {sections.map((section) => (
          <section key={section.name} className="flex flex-col gap-4">
            <h3 className="text-lg font-extrabold tracking-tight">{section.name}</h3>
            {bySize(section.partners).map(({ size, partners }) => (
              <ul
                key={size}
                className={cn('grid', GAP[size])}
                // Boxes of one width, as many as a row holds; on a narrow screen one fills it.
                style={{
                  gridTemplateColumns: `repeat(auto-fill, min(${boxWidth(size)}px, 100%))`,
                }}
              >
                {partners.map((partner) => (
                  <li key={partner.id} className="flex flex-col gap-2">
                    <PartnerTile tenantSlug={tenantSlug} partner={partner} />
                    {size !== 'small' && partner.description && (
                      <p className="text-muted-foreground text-sm">{partner.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          </section>
        ))}
      </div>
    </EditionBlock>
  )
}

/** The box of one partner: its logo or its name, leading to its site when it has a link. */
function PartnerTile({ tenantSlug, partner }: { tenantSlug: string; partner: Shown }) {
  const box =
    'bg-card flex min-w-0 items-center justify-center overflow-hidden rounded-lg border text-center'
  const padding = { padding: PADDING[partner.size] }
  const [src] = usePictureUrls(
    'partner',
    partner.logo ? [{ fileId: partner.logo.fileId, variant: partner.size }] : [],
    ({ fileId }) => partnerLogoUrl(env.VITE_API_URL, tenantSlug, fileId, partner.size),
  )
  const logo = partner.logo ? (
    // A logo read with the session holds its place, named, until it is read.
    !src ? (
      <span role="img" aria-label={partner.name} className="block size-full" />
    ) : (
      <img
        src={src}
        width={partner.logo.width}
        height={partner.logo.height}
        alt={partner.name}
        loading="lazy"
        decoding="async"
        className="h-auto max-h-full w-auto max-w-full object-contain"
      />
    )
  ) : (
    <span className={cn('font-extrabold', partner.size === 'small' ? 'text-sm' : 'text-base')}>
      {partner.name}
    </span>
  )
  // A place of a fixed height, in which a logo of any proportions shrinks to fit.
  const face = (
    <span
      className="flex w-full min-w-0 items-center justify-center"
      style={{ ...LOGO_PLACE[partner.size], maxWidth: '100%' }}
    >
      {logo}
    </span>
  )
  if (!partner.url) {
    return (
      <div className={box} style={padding}>
        {face}
      </div>
    )
  }
  return (
    <a
      href={partner.url}
      target="_blank"
      rel="noreferrer"
      className={cn(box, 'hover:border-primary focus-visible:ring-ring transition-colors')}
      style={padding}
    >
      {face}
    </a>
  )
}
