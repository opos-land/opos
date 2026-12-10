import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { usePageTitle } from '../../../shared/lib/page-title'
import { Loading, NoPermissionView, PageHeader } from '../../../shared/ui'
import { atLeast, useCurrentTenant } from '../../tenants'
import { providerAccountOptions, sellerOptions, testProviderAccountOptions } from '../api/shop'
import { ProviderAccountSection } from '../components/provider-account-section'
import { SellerSection } from '../components/seller-section'

/**
 * What the convention sets once before any of its editions sells (`/settings/shop`): the seller's
 * details, its own payment provider account and the test account its shops are tested through.
 * Reading needs shop>=read, changing shop=write.
 * What one edition sets is in the edition's own menu.
 */
export function ShopSettingsPage() {
  const { t } = useLingui()
  const { tenant, access, api } = useCurrentTenant()
  usePageTitle(t`Shop`, tenant.name)
  const canWrite = atLeast(access.shop, 'write')
  // The sections read these same three, which the query client answers once; the page only
  // needs to know whether any is pending, so that the sections' waits are announced as one.
  const enabled = atLeast(access.shop, 'read')
  const reads = [
    useQuery({ ...sellerOptions(api), enabled }),
    useQuery({ ...providerAccountOptions(api), enabled }),
    useQuery({ ...testProviderAccountOptions(api), enabled }),
  ]

  if (!atLeast(access.shop, 'read')) return <NoPermissionView />

  return (
    <>
      <PageHeader title={<Trans>Shop</Trans>} description={tenant.name} />
      <Loading active={reads.some((read) => read.isPending)}>
        <SellerSection canWrite={canWrite} />
        <ProviderAccountSection canWrite={canWrite} />
        <ProviderAccountSection canWrite={canWrite} mode="test" />
      </Loading>
    </>
  )
}
