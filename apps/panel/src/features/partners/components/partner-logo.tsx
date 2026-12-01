import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { MAX_PARTNER_LOGO_SIZE, type Partner } from '@opos/contract'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IrreversibleAction } from '../../../shared/ui'
import { CatalogImage, ImagePicker } from '../../catalog'
import { useCurrentTenant } from '../../tenants'
import {
  partnerFileOptions,
  partnersKey,
  putPartnerLogoOptions,
  removePartnerLogoOptions,
} from '../api/partners'

/**
 * The logo of a partner (docs/specs/0018-edition-partners.md, L1-L3): one image, which the
 * edition’s page shows at the partner’s size. Setting one replaces the logo the partner had;
 * removing it asks first, since the file goes with it.
 */
export function PartnerLogo({ editionId, partner }: { editionId: string; partner: Partner }) {
  const { t } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const params = { editionId, partnerId: partner.id }
  const name = partner.name
  const refresh = () => queryClient.invalidateQueries({ queryKey: partnersKey(api) })
  const put = useMutation({
    ...putPartnerLogoOptions(api),
    meta: { success: msg`The logo is saved.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removePartnerLogoOptions(api),
    meta: { success: msg`The logo is removed.` },
    onSuccess: refresh,
  })

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl text-sm">
        <Trans>
          The partner’s own logo, which the edition’s page shows at the partner’s size. Without one
          the page shows the partner’s name. It is for everyone once the partner is shown on a
          published edition’s page.
        </Trans>
      </p>
      {partner.logo ? (
        <CatalogImage
          file={partnerFileOptions(api, editionId, partner.logo.fileId, 'small')}
          width={partner.logo.width}
          height={partner.logo.height}
          alt={t`Logo of ${name}`}
        />
      ) : (
        <p className="text-sm">
          <Trans>The partner has no logo.</Trans>
        </p>
      )}
      <ImagePicker
        label={t`New logo`}
        submitLabel={partner.logo ? <Trans>Replace the logo</Trans> : <Trans>Set the logo</Trans>}
        pending={put.isPending}
        limit={MAX_PARTNER_LOGO_SIZE}
        onSubmit={(file) => put.mutateAsync({ params, body: { file } })}
      />
      {partner.logo && (
        <div>
          <IrreversibleAction
            label={<Trans>Remove the logo</Trans>}
            title={<Trans context="a logo of a partner">Remove the logo of {name}?</Trans>}
            action={<Trans>Remove the logo</Trans>}
            onConfirm={() => remove.mutateAsync({ params })}
          >
            <Trans context="a logo of a partner">Its file is deleted with it.</Trans>
          </IrreversibleAction>
        </div>
      )}
    </div>
  )
}
