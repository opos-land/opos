import { adminContract } from './admin'
import { authContract } from './auth'
import { brandingContract } from './branding'
import { myOrdersContract, orderLinksContract } from './buyer-orders'
import { shopVerificationContract } from './shop-verification'
import { catalogContract } from './catalog'
import { checkoutContract, paymentsContract } from './checkout'
import { discountCodesContract } from './discount-codes'
import { spotsContract, travelOptionsContract, venueContract } from './edition-map'
import { editionsContract } from './editions'
import { engagementContract } from './engagement'
import { healthContract } from './health'
import { invitationsContract } from './invitations'
import { meContract } from './me'
import { ordersContract } from './orders'
import { linkPreviewsContract } from './link-previews'
import { partnersContract } from './partners'
import { previewContract } from './preview'
import { questionsContract } from './questions'
import { profileContract } from './profiles'
import { programContract } from './program'
import { publicContract } from './public'
import { salesContract } from './sales'
import { scannerContract, scannersContract } from './scanner'
import { shopContract } from './shop'
import { tenantsContract } from './tenants'

/** The API contract: the API implements it, clients call through it. */
export const contract = {
  health: healthContract,
  auth: authContract,
  me: meContract,
  profile: profileContract,
  tenants: tenantsContract,
  branding: brandingContract,
  editions: editionsContract,
  invitations: invitationsContract,
  program: programContract,
  public: publicContract,
  preview: previewContract,
  shop: shopContract,
  catalog: catalogContract,
  linkPreviews: linkPreviewsContract,
  partners: partnersContract,
  questions: questionsContract,
  venue: venueContract,
  travelOptions: travelOptionsContract,
  spots: spotsContract,
  checkout: checkoutContract,
  orders: ordersContract,
  orderLinks: orderLinksContract,
  shopVerification: shopVerificationContract,
  myOrders: myOrdersContract,
  discountCodes: discountCodesContract,
  sales: salesContract,
  scanners: scannersContract,
  scanner: scannerContract,
  payments: paymentsContract,
  engagement: engagementContract,
  admin: adminContract,
}

export type Contract = typeof contract

export * from './admin'
export * from './auth'
export * from './auth-mfa'
export * from './branding'
export * from './buyer-orders'
export * from './catalog'
export * from './checkout'
export * from './common'
export * from './discount-codes'
export * from './edition-map'
export * from './edition-shop'
export * from './editions'
export * from './engagement'
export * from './errors'
export * from './files'
export * from './health'
export * from './invitations'
export * from './me'
export * from './orders'
export * from './link-previews'
export * from './partners'
export * from './preview'
export * from './questions'
export * from './platform'
export * from './profiles'
export * from './program'
export * from './public'
export * from './sales'
export * from './scanner'
export * from './shop'
export * from './shop-verification'
export * from './tenants'
export * from './text'
