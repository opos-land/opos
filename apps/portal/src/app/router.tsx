import { createBrowserRouter } from 'react-router'
import { AccountPage } from '../features/account'
import {
  ConfirmPage,
  ForgotPasswordPage,
  LoginPage,
  MfaPage,
  RegisterPage,
  RequireSession,
} from '../features/auth'
import { ConventionPage, EditionPage } from '../features/conventions'
import { LandingPage, OrganizersPage, PrivacyPage, TermsPage } from '../features/landing'
import { MyProfilePage, ProfilePage, ReportProfilePage } from '../features/profile'
import {
  CheckoutPage,
  MyOrderPage,
  MyOrdersPage,
  OrderLinkPage,
  ResultPage,
  ShopPage,
} from '../features/shop'
import { VerifyCheckoutPage, VerifyEditionPage, VerifyShopPage } from '../features/verification'
import { NotFoundView } from '../shared/ui'
import { Layout } from './layout'
import { RouteError } from './route-error'

// Routes only mount a view from a feature.
export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/for-organizers', element: <OrganizersPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/auth/confirm', element: <ConfirmPage /> },
      { path: '/auth/mfa', element: <MfaPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      {
        path: '/account',
        element: (
          <RequireSession>
            <AccountPage />
          </RequireSession>
        ),
      },
      {
        path: '/account/profile',
        element: (
          <RequireSession>
            <MyProfilePage />
          </RequireSession>
        ),
      },
      {
        path: '/account/orders',
        element: (
          <RequireSession>
            <MyOrdersPage />
          </RequireSession>
        ),
      },
      {
        path: '/account/orders/:tenantSlug/:orderId',
        element: (
          <RequireSession>
            <MyOrderPage />
          </RequireSession>
        ),
      },
      { path: '/profiles/:profileId', element: <ProfilePage /> },
      { path: '/profiles/:profileId/report', element: <ReportProfilePage /> },
      // A convention's pages at the root: a fixed path above outranks a slug wherever it is
      // declared, and a slug never takes one (RESERVED_TENANT_SLUGS of packages/db).
      { path: '/:tenantSlug', element: <ConventionPage /> },
      { path: '/:tenantSlug/:editionSlug', element: <EditionPage /> },
      { path: '/:tenantSlug/:editionSlug/shop', element: <ShopPage /> },
      { path: '/:tenantSlug/:editionSlug/shop/checkout', element: <CheckoutPage /> },
      { path: '/:tenantSlug/:editionSlug/shop/result/:orderId', element: <ResultPage /> },
      // An order opened by the link from its email: the token comes after the `#`.
      { path: '/order', element: <OrderLinkPage /> },
      // The shop of an edition not open yet, shown to the holder of a verification link: the
      // token comes after the `#` of each address.
      { path: '/verify', element: <VerifyEditionPage /> },
      { path: '/verify/shop', element: <VerifyShopPage /> },
      { path: '/verify/checkout', element: <VerifyCheckoutPage /> },
      { path: '*', element: <NotFoundView /> },
    ],
  },
])
