import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  type Edition,
  type LinkPreview,
  type LinkPreviewPage,
  MAX_LINK_PREVIEW_DESCRIPTION,
  MAX_LINK_PREVIEW_IMAGE_SIZE,
} from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { env } from '../../../shared/config/env'
import {
  Button,
  ErrorMessage,
  FormField,
  Input,
  IrreversibleAction,
  FormSkeleton,
  Loading,
  TextSkeleton,
} from '../../../shared/ui'
import { ImagePicker } from '../../catalog'
import { useCurrentTenant } from '../../tenants'
import { type LinkPreviewRoutes, linkPreviewRoutes, linkPreviewsKey } from '../api/link-previews'
import { useConventionLanguage } from '../hooks/use-convention-language'
import { cardPicture, cardText } from '../model/link-preview'
import { LinkPreviewCard } from './link-preview-card'

/** The portal's host, as a preview names where its link leads. */
const portalHost = () => new URL(env.VITE_PORTAL_URL).host

/**
 * The preview of a page's shared link with what makes it (docs/specs/0024-link-previews.md,
 * N2-N3): the description and the picture of the page beside the preview, which shows the
 * description as it is typed and, in place of what the page has not, what its link shows instead.
 * A member who may change them sets both; a member who may read them sees them and the preview.
 */
export function LinkPreviewEditor({
  page,
  edition,
  canWrite,
}: {
  page: LinkPreviewPage
  /** The edition of an edition's page or its shop. */
  edition?: Edition
  canWrite: boolean
}) {
  const { api } = useCurrentTenant()
  const routes = linkPreviewRoutes(api, page, edition?.id)
  const preview = useQuery(routes.query)

  if (preview.isPending) {
    return (
      <Loading>
        <FormSkeleton fields={2} />
      </Loading>
    )
  }
  if (preview.isError) return <ErrorMessage error={preview.error} />
  return (
    <Editor
      // What the page holds by now fills the form anew.
      key={preview.data.description ?? ''}
      page={page}
      edition={edition}
      canWrite={canWrite}
      preview={preview.data}
      routes={routes}
    />
  )
}

function Editor({
  page,
  edition,
  canWrite,
  preview,
  routes,
}: {
  page: LinkPreviewPage
  edition?: Edition
  canWrite: boolean
  preview: LinkPreview
  routes: LinkPreviewRoutes
}) {
  const { t } = useLingui()
  const { tenant, api } = useCurrentTenant()
  const language = useConventionLanguage(tenant.defaultLocale)
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState(preview.description ?? '')
  // A page's change changes what the others show in its place.
  const refresh = () => queryClient.invalidateQueries({ queryKey: linkPreviewsKey(api) })
  const describe = useMutation({
    mutationFn: routes.set,
    meta: { success: msg`The description is saved.` },
    onSuccess: refresh,
  })
  const put = useMutation({
    mutationFn: routes.putImage,
    meta: {
      success: msg({ message: 'The picture is saved.', context: 'the picture of a link preview' }),
    },
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: routes.removeImage,
    meta: {
      success: msg({
        message: 'The picture is removed.',
        context: 'the picture of a link preview',
      }),
    },
    onSuccess: refresh,
  })

  const picture = cardPicture(page, preview, {
    apiUrl: env.VITE_API_URL,
    tenantSlug: tenant.slug,
    editionId: edition?.id,
  })
  const text = language && cardText(language, page, tenant, edition, typed, preview)
  const length = typed.length
  const max = MAX_LINK_PREVIEW_DESCRIPTION

  return (
    <div className="flex flex-wrap gap-6">
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col gap-6">
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            describe.mutate(typed.trim() || null)
          }}
        >
          <FormField
            label={t`Description`}
            hint={t`One line. Left empty, the link says what the preview shows now.`}
          >
            {(control) => (
              <>
                <Input
                  {...control}
                  disabled={!canWrite}
                  maxLength={max}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                />
                <p className="text-muted-foreground text-right text-xs tabular-nums">
                  <Trans>
                    {length} of {max} characters
                  </Trans>
                </p>
              </>
            )}
          </FormField>
          {canWrite && (
            <div>
              <Button type="submit" disabled={describe.isPending}>
                <Trans>Save the description</Trans>
              </Button>
            </div>
          )}
        </form>
        <div className="flex flex-col gap-3">
          <p className="max-w-xl">
            {preview.image ? (
              <Trans>
                The page has a picture of its own. Links show it cropped from its middle to 1200 ×
                630 pixels.
              </Trans>
            ) : (
              <Trans>
                The page has no picture of its own: its link shows the one in the preview. A picture
                of the page’s own needs at least 1200 × 630 pixels, and links show it cropped from
                its middle to that size.
              </Trans>
            )}
          </p>
          {canWrite && (
            <ImagePicker
              label={t`Preview picture`}
              submitLabel={
                preview.image ? (
                  <Trans context="the picture of a link preview">Replace the picture</Trans>
                ) : (
                  <Trans context="the picture of a link preview">Set the picture</Trans>
                )
              }
              pending={put.isPending}
              limit={MAX_LINK_PREVIEW_IMAGE_SIZE}
              onSubmit={(file) => put.mutateAsync(file)}
            />
          )}
          {canWrite && preview.image && (
            <div>
              <IrreversibleAction
                label={<Trans context="the picture of a link preview">Remove the picture</Trans>}
                title={<Trans>Remove the picture of the link preview?</Trans>}
                action={<Trans context="the picture of a link preview">Remove the picture</Trans>}
                onConfirm={() => remove.mutateAsync()}
              >
                <Trans>
                  Its file is deleted with it, and the link shows another picture in its place, as
                  the preview then does.
                </Trans>
              </IrreversibleAction>
            </div>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-[999_1_20rem] flex-col gap-2">
        {text ? (
          <LinkPreviewCard
            host={portalHost()}
            title={text.title}
            description={text.description}
            picture={picture}
          />
        ) : (
          <Loading>
            <TextSkeleton lines={4} />
          </Loading>
        )}
        <p className="text-muted-foreground max-w-md">
          <Trans>
            Messaging apps and social networks each show a link their own way, from the same
            picture, title and description.
          </Trans>
        </p>
      </div>
    </div>
  )
}
