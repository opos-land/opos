import { useLingui } from '@lingui/react/macro'
import { LINK_PREVIEW_IMAGE } from '@opos/contract'
import { cn } from 'cn'
import { CatalogImage } from '../../catalog'
import { useCurrentTenant } from '../../tenants'
import { linkPreviewFileOptions } from '../api/link-previews'
import { type CardPicture, type PictureSource } from '../model/link-preview'

const { width, height } = LINK_PREVIEW_IMAGE

/** A picture of the card: across its top, cropped as links show it, or a small logo beside it. */
function CardImage({ source, large, alt }: { source: PictureSource; large: boolean; alt: string }) {
  const { api } = useCurrentTenant()
  if (source.at !== 'url') {
    return (
      <CatalogImage
        file={linkPreviewFileOptions(api, source.at, source.editionId, source.fileId)}
        width={width}
        height={height}
        alt={alt}
        className="w-full rounded-none border-0 object-cover"
      />
    )
  }
  return (
    <img
      src={source.url}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={
        large
          ? 'aspect-[1200/630] w-full object-cover'
          : 'size-20 shrink-0 rounded-md border object-contain'
      }
    />
  )
}

/**
 * The preview of a shared link as messaging apps and social networks commonly draw one
 * (docs/specs/0024-link-previews.md, N2): the picture across the top, or the logo small beside the
 * text, then the portal's host, the title and the description.
 */
export function LinkPreviewCard({
  host,
  title,
  description,
  picture,
}: {
  host: string
  title: string
  description: string
  picture: CardPicture | null
}) {
  const { t } = useLingui()
  const alt = t`Picture of the link preview`
  return (
    <figure
      aria-label={t`How the link looks when shared`}
      className="bg-card text-card-foreground w-full max-w-md overflow-hidden rounded-lg border"
    >
      {picture?.large && <CardImage source={picture.source} large alt={alt} />}
      <figcaption className={cn('flex gap-3 p-3', picture?.large && 'border-t')}>
        {picture && !picture.large && <CardImage source={picture.source} large={false} alt={alt} />}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-muted-foreground truncate text-xs uppercase">{host}</span>
          <span className="line-clamp-2 font-semibold">{title}</span>
          <span className="text-muted-foreground line-clamp-3 text-sm">{description}</span>
        </span>
      </figcaption>
    </figure>
  )
}
