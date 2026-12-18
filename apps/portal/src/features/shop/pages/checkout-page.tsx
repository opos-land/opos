import { Trans, useLingui } from '@lingui/react/macro'
import { type Account, type Cart, type MyOrder, type Offer, type PlacedOrder } from '@opos/contract'
import { formatDateTime, isLocale } from '@opos/i18n'
import { errorMessage } from '@opos/i18n/errors'
import { ORPCError } from '@orpc/client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { type FormEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { resultPath, shopPath } from '../../../shared/config/routes'
import { errorCode, isNotFound } from '../../../shared/lib/errors'
import { activeLocale } from '../../../shared/lib/i18n'
import { useWideScreen } from '../../../shared/lib/media'
import { notifyFailure } from '../../../shared/lib/notify'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Blocks,
  Button,
  buttonVariants,
  ErrorMessage,
  linkClass,
  FormSkeleton,
  PageSkeleton,
  NotFoundView,
  Notice,
  Page,
  Skeleton,
} from '../../../shared/ui'
import { loginPath, registerPath } from '../../auth'
import { PictureSource, PreviewNotice, usePreviewEdition } from '../../preview'
import {
  conventionOptions,
  discountQuoteOptions,
  editionOptions,
  myOrdersOptions,
  offerKey,
  passBotCheck,
  placeOrder,
  startPaymentAttempt,
} from '../api/shop'
import { AddOnsStep } from '../components/add-ons-step'
import { isBlocked } from '../model/age-bands'
import { HolderStep } from '../components/holder-step'
import { MerchStep } from '../components/merch-step'
import { SellerBand, SellerMissing } from '../components/seller-band'
import { formatMoment } from '../components/preview-moment'
import { stepName, StepsNav } from '../components/steps-nav'
import { type DiscountState, lineName, SummaryStep } from '../components/summary-step'
import { useMoney } from '../hooks/use-money'
import { useShownOffer } from '../hooks/use-shown-offer'
import {
  beginCheckout,
  belowLowestCharge,
  cartOf,
  clearDraft,
  type Draft,
  extensionDraft,
  type FieldIssue,
  fitToOffer,
  holderIssues,
  loadDraft,
  newPlacementKey,
  orderBody,
  previewDrafts,
  quoteOf,
  rekeyed,
  resumeExtension,
  saveDraft,
  type StepId,
  stepsOf,
  summaryIssues,
  ticketTypeOf,
  verificationDrafts,
  withTicketType,
} from '../model/checkout'
import { leaveTo } from '../model/leave'
import { keepResultToken } from '../model/result-token'
import { BackIcon } from '../../../shared/ui'

/**
 * Why a visitor signs in (docs/PRODUCT.md, Checkout and orders): a free ticket is an account's,
 * which holds one an edition; any other order with nothing to pay sends its QR code only to an
 * address an account confirmed. Announced as it appears, as when a discount code brings the
 * total to zero.
 */
function AccountNeeded({ freeTicket }: { freeTicket: boolean }) {
  return (
    <Alert role="status">
      <AlertTitle>
        {freeTicket ? (
          <Trans>A free ticket needs an account</Trans>
        ) : (
          <Trans>A free order needs an account</Trans>
        )}
      </AlertTitle>
      <AlertDescription>
        {freeTicket ? (
          <Trans>
            A free ticket is ordered only from an account, which holds one free ticket for each
            edition. Sign in or create an account to place the order.
          </Trans>
        ) : (
          <Trans>
            For security, the QR code of a free order is sent only to the confirmed email address of
            an account. Sign in or create an account to place the order.
          </Trans>
        )}
      </AlertDescription>
    </Alert>
  )
}

/**
 * The checkout while it waits: "Buy more" has a title of its own, which is not known as yet. The
 * hero keeps the places of what is ordered and of the steps under it, which come with the data.
 */
function CheckoutSkeleton({ extending }: { extending: boolean }) {
  return (
    <PageSkeleton
      title={extending ? undefined : <Trans>Checkout</Trans>}
      width="wide"
      extra={
        <Blocks>
          <Skeleton data-slot="skeleton-extra" className="h-5 w-40" />
        </Blocks>
      }
      tabs={
        <Blocks>
          <div data-slot="skeleton-steps" className="flex flex-wrap gap-1.5 lg:gap-2">
            <Skeleton className="h-8 w-44 rounded-full" />
            <Skeleton className="h-8 w-12 rounded-full lg:w-36" />
          </div>
        </Blocks>
      }
    >
      <FormSkeleton fields={3} />
    </PageSkeleton>
  )
}

/** The cart of a checkout that holds nothing: never priced, it only shapes a query that is off. */
const NO_CART: Cart = { ticket: null, addOnIds: [], items: [] }

/** Whether the shop refused the placement key an order was sent with, saying nothing of why. */
const keyRefused = (error: unknown) =>
  error instanceof ORPCError &&
  errorCode(error) === 'request.invalid' &&
  (error.data as { field?: unknown } | undefined)?.field === 'placementKey'

/** The ticket type the address asks for: an identifier, `none` for merchandise alone, or nothing. */
const asked = (value: string | null) =>
  value === null ? undefined : value === 'none' ? null : value

/**
 * The checkout of an edition's shop (docs/specs/0004-checkout-and-orders.md, C1-C19, O1-O10).
 * This part reads what the checkout stands on: the convention, the edition, the offer and who is
 * signed in. The checkout itself begins once all of them are known. With `extends` in its
 * address it is "Buy more" (docs/specs/0009-buyer-self-service.md, B1-B6): a signed-in account
 * adds to its own paid order of this edition, and a visitor is asked to sign in.
 */
export function CheckoutPage() {
  const { t } = useLingui()
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const [params] = useSearchParams()
  usePageTitle(t`Checkout`)
  const account = useSession((state) => state.account)
  const sessionReady = useSession((state) => state.status !== 'loading')
  const convention = useQuery(conventionOptions(tenantSlug))
  const edition = useQuery(editionOptions(tenantSlug, editionSlug))
  // The orgs of an edition walk its checkout before it is public, and order nothing
  // (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S3-S4).
  const seen = usePreviewEdition(tenantSlug, editionSlug)
  const shown = useShownOffer(tenantSlug, editionSlug, params.get('at'))
  const location = useLocation()
  // A preview's way back leads to the shop at the moment it was chosen at.
  const shop = shopPath(tenantSlug, editionSlug, params.get('at'))
  const ticketType = params.get('ticketType')
  const extendsId = params.get('extends')
  // The account's own orders, among which "Buy more" finds the one it adds to.
  const mine = useQuery({
    ...myOrdersOptions(tenantSlug),
    enabled: extendsId !== null && account !== null,
  })

  const unpublished = edition.isError && isNotFound(edition.error)
  if (convention.isError) {
    return isNotFound(convention.error) ? (
      <NotFoundView />
    ) : (
      <ErrorMessage error={convention.error} />
    )
  }
  if (edition.isError && !unpublished) return <ErrorMessage error={edition.error} />
  if (shown.status === 'error') return <ErrorMessage error={shown.error} />
  if (shown.status === 'not-found') return <NotFoundView />
  if (
    convention.isPending ||
    edition.isPending ||
    shown.status === 'pending' ||
    !sessionReady ||
    (unpublished && !seen.settled)
  ) {
    return <CheckoutSkeleton extending={extendsId !== null} />
  }
  const editionId = edition.data?.id ?? seen.edition?.id
  if (!editionId) return <NotFoundView />
  // A closed shop sells nothing: its page says so. Its orgs walk it before it opens, with no "Buy
  // more", which adds to an order the shop sold.
  if (!shown.offer.open && !shown.preview) return <Navigate to={shop} replace />
  if (shown.preview && extendsId !== null) return <Navigate to={shop} replace />

  let extending: MyOrder | undefined
  if (extendsId !== null) {
    // A visitor has no "Buy more": it is the account's own order that is added to.
    if (!account) {
      return <Navigate to={loginPath(`${location.pathname}${location.search}`)} replace />
    }
    if (mine.isError) return <ErrorMessage error={mine.error} />
    if (mine.isPending) return <CheckoutSkeleton extending />
    extending = mine.data.find(
      (order) => order.id === extendsId && order.edition.id === editionId && order.bought !== null,
    )
    // Not the account's, not of this edition or not paid: nothing is added to it.
    if (!extending) return <Navigate to={shop} replace />
  }

  return (
    // The pictures of an unpublished edition are its orgs' alone, read with the session.
    <PictureSource value={unpublished ? { tenantSlug, editionId } : null}>
      <Checkout
        // Another ticket type asked for, another order added to, another account, or a shop that
        // opened or closed meanwhile, begins the checkout anew from what the tab kept.
        key={`${shown.preview ? (shown.offer.testing ? 'test' : 'preview') : 'shop'}:${ticketType ?? ''}:${extendsId ?? ''}:${account?.id ?? ''}`}
        tenantSlug={tenantSlug}
        editionSlug={editionSlug}
        editionId={editionId}
        timeZone={convention.data.timezone}
        offer={shown.offer}
        preview={shown.preview}
        // A test is ordered from now; a preview names a moment to come it is priced at.
        later={
          shown.preview &&
          shown.offer.moments.length > 0 &&
          shown.offer.at !== shown.offer.moments[0]
            ? shown.offer.at
            : undefined
        }
        shop={shop}
        unpublished={unpublished}
        account={account}
        wanted={asked(ticketType)}
        extending={extending}
      />
    </PictureSource>
  )
}

/**
 * The steps with the current one marked, the ticket type's name and the running total, updated at
 * once on every change. What the buyer entered is kept in the tab until the order is placed, so
 * Back and a reload lose nothing. The API enforces every rule again when the order is placed.
 */
export function Checkout({
  tenantSlug,
  editionSlug,
  editionId,
  timeZone,
  offer: shownOffer,
  preview,
  later,
  shop,
  unpublished,
  account,
  wanted,
  extending,
  verification,
}: {
  tenantSlug: string
  editionSlug: string
  editionId: string
  timeZone: string
  offer: Offer
  /**
   * Whether only the edition's orgs see the checkout: its shop is not open or its edition not
   * published. It is walked as the open shop's, and nothing is ordered, unless the shop is in
   * test mode: its orgs then order in it, each order a test order.
   */
  preview: boolean
  /**
   * The moment to come a preview is priced at, which it names
   * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
   */
  later?: string
  /** The shop's page, which a preview's is at the moment the checkout is priced at. */
  shop: string
  /** Whether the edition is not published, which a preview says. */
  unpublished: boolean
  account: Account | null
  wanted: string | null | undefined
  /** The account's paid order "Buy more" adds to. */
  extending?: MyOrder
  /**
   * Set for the holder of a shop's verification link, who walks the checkout to the Summary as a
   * buyer will and orders nothing: no account is asked, no discount code is priced, and its notice
   * stands where the organizers' does (docs/specs/0030-shop-verification-link.md, V5, V6, V8).
   */
  verification?: { notice: ReactNode }
}) {
  const { i18n, t } = useLingui()
  // A preview is priced as the open shop will price it; its order is never placed.
  const offer = useMemo(
    () => (preview ? { ...shownOffer, open: true } : shownOffer),
    [preview, shownOffer],
  )
  /**
   * Whether the orgs order in a shop in test mode, through its account routes, each order a test
   * order (docs/specs/0023-test-a-shop-with-a-test-account.md, O1).
   */
  const verifying = verification !== undefined
  const testing = preview && !verifying && shownOffer.testing
  // A preview's checkout, and a test's, is kept apart, so that it never carries into a buyer's;
  // a verification link's apart from both.
  const keptAs = verifying
    ? verificationDrafts(editionSlug)
    : preview
      ? previewDrafts(editionSlug)
      : editionSlug
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const money = useMoney(offer.currency)
  const wide = useWideScreen()
  const formId = useId()
  const signedIn = account !== null
  /** The account the checkout is entered under and kept for: a visitor's is nobody's. */
  const accountId = account?.id ?? null

  const [begun] = useState(() => {
    const kept = loadDraft(tenantSlug, keptAs, extending?.id, accountId)
    const start = extending
      ? {
          // "Buy more" has a checkout of its own, kept apart from the edition's.
          draft: kept ? resumeExtension(offer, kept, extending) : extensionDraft(offer, extending),
          removedAddOns: [],
          ask: false,
        }
      : beginCheckout(
          offer,
          kept,
          wanted,
          // A signed-in buyer's name is filled in from the account.
          account ? [account.firstName, account.lastName].filter(Boolean).join(' ') : '',
        )
    // The tab may have kept it for long: what the shop no longer offers leaves it.
    const fitted = start.draft && fitToOffer(offer, start.draft)
    return {
      ...start,
      // Begun with another content than the tab kept, it is placed with a key of its own.
      draft: fitted ? rekeyed(kept, fitted.draft) : null,
      dropped: !!fitted?.dropped,
      changedConsents: fitted?.changedConsents ?? [],
    }
  })
  const [draft, setKept] = useState(begun.draft)
  /**
   * Every change of the checkout: one of what it orders draws a new placement key, so the order
   * placed for what it was is never the answer to what it is now.
   */
  const setDraft = (next: Draft | ((current: Draft | null) => Draft | null)) =>
    setKept((current) => {
      const after = typeof next === 'function' ? next(current) : next
      return after && rekeyed(current, after)
    })
  /** Whether the checkout lost something the shop no longer offers: the buyer is told. */
  const [dropped, setDropped] = useState(begun.dropped)
  /**
   * The consents whose document changed since the buyer accepted them, so that they are accepted
   * no longer: each says so on the Summary until the buyer accepts it again.
   */
  const [changedConsents, setChangedConsents] = useState<readonly string[]>(begun.changedConsents)
  const consentsChanged = (ids: readonly string[]) =>
    setChangedConsents((held) => [...new Set([...held, ...ids])])
  const [fittedTo, setFittedTo] = useState(offer)
  // The offer was read again, as it is after the shop refused an order: the checkout follows it.
  if (fittedTo !== offer) {
    setFittedTo(offer)
    const fitted = draft && fitToOffer(offer, draft)
    if (fitted && fitted.draft !== draft) setDraft(fitted.draft)
    if (fitted?.dropped) setDropped(true)
    if (fitted && fitted.changedConsents.length > 0) consentsChanged(fitted.changedConsents)
  }
  /** Whether the buyer still has to say what becomes of the merchandise chosen before. */
  const [asking, setAsking] = useState(begun.ask)
  const [removed, setRemoved] = useState(begun.removedAddOns)
  // The paid ticket type and band the buyer kept over a free one (A8): held here, so that going
  // back to the first step does not offer it again.
  const [keptPaid, setKeptPaid] = useState<string | null>(null)
  /** The steps the buyer tried to leave: their errors show from then on, never before. */
  const [tried, setTried] = useState<ReadonlySet<StepId>>(new Set())
  /** What ran out since it was chosen, marked on its step. */
  const [ranOut, setRanOut] = useState<string | null>(null)
  const [newTotal, setNewTotal] = useState<number | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)
  /** The order this checkout placed, once it has. */
  const placedId = useRef<string | null>(null)

  /**
   * The shop refused the checkout's placement key twice over: the order is not placed, and the
   * Summary says so until the buyer tries again.
   */
  const [unplaced, setUnplaced] = useState(false)

  const change = (changes: Partial<Draft>) =>
    setDraft((current) => (current ? { ...current, ...changes } : current))

  // Kept in the tab on every change, so a reload resumes on the same step with the same data. A
  // checkout whose order is placed is over: a change still on its way then keeps nothing.
  useEffect(() => {
    if (draft && placedId.current === null) saveDraft(tenantSlug, keptAs, draft, accountId)
  }, [draft, tenantSlug, keptAs, accountId])

  const step = draft?.step
  useEffect(() => {
    // The heading of a new step takes the focus, so a screen reader starts where the step does.
    heading.current?.focus()
  }, [step])

  // A discount code is priced by the shop, which alone knows its terms: the Summary asks for
  // the cart's price with the code, again whenever the cart or the code changes. "Buy more"
  // names the order it adds to, so the cart is priced as it is then placed.
  const entered = draft?.discountCode.trim() ?? ''
  const coded = useQuery({
    ...discountQuoteOptions(
      { slug: tenantSlug, editionSlug, editionId },
      draft ? cartOf(draft) : NO_CART,
      entered,
      draft?.extending?.orderId,
      testing,
    ),
    enabled: draft !== null && entered !== '' && (!preview || testing),
    retry: false,
  })

  const place = useMutation({
    mutationFn: async (order: { draft: Draft; totalMinor: number; withCode: boolean }) => {
      const at = { slug: tenantSlug, editionSlug, editionId }
      // Every try is sent with a bot check of its own: the API spends a solution on the first.
      const send = async (sent: Draft): Promise<PlacedOrder> => {
        const botCheckToken = await passBotCheck()
        // Solving takes a moment, and the session is the browser's: an account that signed in or
        // out meanwhile, as in another tab, is sent no order of the cart this one began.
        if ((useSession.getState().account?.id ?? null) !== accountId) {
          throw new Error('The account changed while the order was being sent')
        }
        return placeOrder(
          at,
          orderBody(sent, order.totalMinor, botCheckToken, signedIn, order.withCode),
          signedIn,
        )
      }
      const placed = await send(order.draft).catch((error: unknown) => {
        if (!keyRefused(error)) throw error
        // The key placed an order this checkout is no longer answered with, as one that expired
        // since. It is nothing the buyer entered or can correct: the same order is sent once
        // more with a new key, and only that once. The checkout keeps the new key, unless it
        // changed meanwhile and drew its own: the answer to this try may never arrive too.
        const placementKey = newPlacementKey()
        setDraft((current) =>
          current?.placementKey === order.draft.placementKey
            ? { ...current, placementKey }
            : current,
        )
        return send({ ...order.draft, placementKey })
      })
      // The order is placed: the checkout is over, and its result page opens with the token.
      placedId.current = placed.orderId
      keepResultToken(placed.orderId, placed.resultToken)
      clearDraft(tenantSlug, keptAs, order.draft.extending?.orderId)
      if (placed.status === 'paid') return { placed, redirectUrl: null }
      try {
        const started = await startPaymentAttempt(at, placed.orderId, placed.resultToken, signedIn)
        return { placed, redirectUrl: started.redirectUrl }
      } catch (error) {
        // The order stands and holds its stock: its result page offers another try.
        notifyFailure(error)
        return { placed, redirectUrl: null }
      }
    },
    // The page shows what came of it itself.
    meta: { success: false, failure: false },
    onSuccess: ({ placed, redirectUrl }) => {
      if (redirectUrl) leaveTo(redirectUrl)
      else void navigate(resultPath(tenantSlug, editionSlug, placed.orderId), { replace: true })
    },
    onError: (error) => {
      const code = errorCode(error)
      const data: unknown = error instanceof ORPCError ? error.data : undefined
      const named = (data ?? {}) as {
        kind?: unknown
        id?: unknown
        totalMinor?: unknown
        consent?: unknown
      }
      // What the shop offers changed: it is read again, and the buyer sees it as it is now.
      void queryClient.invalidateQueries({ queryKey: offerKey(tenantSlug, editionSlug) })
      if (keyRefused(error)) {
        // The second key in a row: nothing more is sent by itself. The Summary says that the
        // order is not placed, and the buyer's own next try is sent with a new key.
        change({ placementKey: newPlacementKey() })
        return setUnplaced(true)
      }
      if (code === 'order.unavailable' && named.kind === 'discount-code') {
        // The code was used up or ended since it was applied: asked again, the shop refuses
        // it, and the Summary says so beside the code.
        void coded.refetch()
        return
      }
      if (code === 'order.unavailable' && typeof named.id === 'string') {
        // Back to the step of what ran out, with it marked.
        setRanOut(named.id)
        if (named.kind === 'add-on') return change({ step: 'add-ons' })
        if (named.kind === 'variant') return change({ step: 'merch' })
      }
      if (code === 'order.total-changed' && typeof named.totalMinor === 'number') {
        // A total never changes silently: the buyer is shown the new one and confirms it. With
        // a discount code the total shown is the shop's own price of the cart, so that is asked
        // again; nothing is placed while it is.
        if (entered !== '') void coded.refetch()
        return setNewTotal(named.totalMinor)
      }
      if (code === 'order.email-refused') change({ step: 'holder' })
      if (code === 'order.consent-changed' && typeof named.consent === 'string') {
        // The document of a consent changed since the buyer accepted it. The consent is
        // accepted no longer and says so on its step, the Summary, where the offer read again
        // links the version in force: the buyer reads it and accepts the consent again.
        const consentId = named.consent
        consentsChanged([consentId])
        setDraft(
          (current) =>
            current && {
              ...current,
              step: 'summary',
              consents: current.consents.filter((own) => own.consentId !== consentId),
            },
        )
      }
      notifyFailure(error)
    },
  })

  // Back from the provider's page, a browser may show this page again out of its memory, as it
  // was left: with its order placed and nothing more to do here. The order's result takes over.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (!event.persisted || placedId.current === null) return
      void navigate(resultPath(tenantSlug, editionSlug, placedId.current), { replace: true })
    }
    window.addEventListener('pageshow', shown)
    return () => window.removeEventListener('pageshow', shown)
  }, [navigate, tenantSlug, editionSlug])

  // Nothing chosen and nothing kept: the listing is where a checkout starts.
  if (!draft) return <Navigate to={shop} replace />

  // The buyer returned to the listing and picked another ticket type with merchandise chosen:
  // they say whether to keep it. Add-ons the new one does not offer are removed, with a notice.
  if (asking && wanted !== undefined) {
    const swap = (keepMerchandise: boolean) => {
      const next = withTicketType(offer, draft, wanted, keepMerchandise)
      setRemoved(next.removedAddOns)
      setDraft(next.draft)
      setAsking(false)
    }
    return (
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              <Trans>Keep the merchandise you chose?</Trans>
            </AlertDialogTitle>
            <AlertDialogDescription>
              <Trans>
                You picked another ticket type. Merchandise it does not offer is removed either way.
              </Trans>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => swap(false)}>
              <Trans>Remove the merchandise</Trans>
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => swap(true)}>
              <Trans>Keep the merchandise</Trans>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )
  }

  const type = ticketTypeOf(offer, draft)
  const merchOnly = draft.ticketTypeId === null
  // A ticket type that is gone from the offer cannot be checked out: back to the listing, where
  // picking another one carries over what was entered.
  if (!merchOnly && !type) return <Navigate to={shop} replace />

  const steps = stepsOf(offer, draft)
  const current: StepId = steps.includes(draft.step) ? draft.step : steps[0]!
  const index = steps.indexOf(current)
  const local = quoteOf(offer, draft)
  // The shop's own price of the cart with the code, while it takes the code.
  const applied = entered !== '' && coded.isSuccess && !('problem' in local)
  const quote = applied ? coded.data : local
  const lines = 'problem' in quote ? [] : quote.lines
  const totalMinor = 'problem' in quote ? 0 : quote.totalMinor
  const freeTicket = !('problem' in quote) && quote.freeTicket
  // What of the cart cannot be had as the offer now stands. A cart with nothing in it is not
  // one of them: its step asks for something to order.
  const problem = 'problem' in local && local.problem.kind !== 'empty' ? local.problem : null
  /** What ran out since it was chosen, as the shop said on refusing the order or as the offer shows. */
  const marked = ranOut ?? (problem && 'id' in problem ? problem.id : null)
  const refused = coded.isError && errorCode(coded.error) === 'discount-code.refused'
  const discount: DiscountState = {
    applied,
    refused: entered !== '' && refused,
    pending: entered !== '' && coded.isFetching,
    failure: entered !== '' && coded.isError && !refused ? coded.error : null,
  }
  const issues = holderIssues(offer, draft, account?.email ?? null)
  // The Summary stays, for the buyer to see the total and change the discount code, but places
  // nothing the provider cannot take.
  const tooLow = belowLowestCharge(offer, totalMinor)
  // A band the edition blocks shows its message in place of the step, and the buyer goes no further.
  const bandBlocked = !merchOnly && isBlocked(offer, draft.ageBand)
  // A band the ticket type is not sold for stops the buyer too, and says so as soon as it is
  // chosen: no other field shows what is wrong with it before the buyer tried to go on.
  const bandNotSold = issues.ageBand === 'not-allowed'
  const shownIssues: Record<string, FieldIssue> = tried.has('holder')
    ? issues
    : bandNotSold
      ? { ageBand: 'not-allowed' }
      : {}
  /** The free ticket type the buyer takes in place of the paid one, with what was entered kept. */
  const switchTicketType = (ticketTypeId: string) => {
    const next = withTicketType(offer, draft, ticketTypeId, true)
    setRemoved(next.removedAddOns)
    setDraft(next.draft)
  }
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const here = `${location.pathname}${location.search}`
  /**
   * An order of merchandise alone with no item, as one the shop took all the items out of: the
   * Merch step asks for one, and the Summary has no order to show.
   */
  const emptyMerchOnly = merchOnly && !draft.extending && draft.items.length === 0
  /** Such an order with no item to add either: the offer sells no merchandise alone now. */
  const noMerchAlone = emptyMerchOnly && !offer.merchOnly
  /** "Buy more" with nothing chosen: there is nothing to order. */
  const nothingMore =
    draft.extending !== null && draft.addOnIds.length === 0 && draft.items.length === 0
  const firstNumber = draft.extending?.number

  // A buyer who is not signed in is offered, before the email is asked, to go on without an
  // account or to sign in or create one.
  const gate = !verifying && current === 'holder' && !signedIn && !draft.asVisitor
  /**
   * An order with nothing to pay, or with a free ticket, is placed only from an account
   * (docs/PRODUCT.md, Checkout and orders): such a visitor is asked to sign in or create one
   * instead.
   */
  const needsAccount = !verifying && !signedIn && (totalMinor === 0 || freeTicket)
  // Asked at the Summary in the place of the order, while nothing else stands in its way.
  const askAccount = current === 'summary' && !problem && !emptyMerchOnly && needsAccount
  const signIn = (
    <Link to={loginPath(here)} className={buttonVariants()}>
      <Trans>Sign in</Trans>
    </Link>
  )
  const createAccount = (
    <Link to={registerPath(here)} className={cn(buttonVariants({ variant: 'outline' }))}>
      <Trans>Create an account</Trans>
    </Link>
  )

  /** The order is being placed, or is placed and the page is about to be left. */
  const placing = place.isPending || place.isSuccess

  const go = (to: StepId) => {
    setRanOut(null)
    change({ step: to })
  }
  const next = (event: FormEvent) => {
    event.preventDefault()
    setTried((left) => new Set(left).add(current))
    if (current === 'holder' && Object.keys(issues).length > 0) {
      // Each field shows its own message, and the first one takes the focus.
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )
      return
    }
    // An order of merchandise alone needs at least one item.
    if (current === 'merch' && emptyMerchOnly) return
    if (current === 'summary') {
      // What the first step asks holds when the order is placed too. A checkout that reached
      // the Summary without it, as one kept from before the edition asked for it, goes back.
      if (steps.includes('holder') && Object.keys(issues).length > 0) {
        setTried((left) => new Set(left).add('holder'))
        return go('holder')
      }
      const missing = summaryIssues(offer, draft, totalMinor)
      if (missing.consents.length > 0 || missing.provider || missing.guardian) return
      if ('problem' in quote || needsAccount || tooLow) return
      // Never at a price the buyer has not seen: the code's is still being asked.
      if (discount.pending) return
      // One order a checkout: none while it is being placed, and none once it is, while the
      // browser still leaves for the provider or for the result. A preview places none.
      if (placing || (preview && !testing)) return
      setNewTotal(null)
      setUnplaced(false)
      place.mutate({ draft, totalMinor, withCode: applied })
      return
    }
    go(steps[index + 1]!)
  }

  const backStep = index > 0 ? steps[index - 1]! : null

  return (
    <Page
      width="wide"
      below={
        // docs/specs/0029-seller-details-on-the-shops-pages.md, R1 and R5: a preview or a test
        // without a seller says its details are incomplete.
        offer.seller ? (
          <SellerBand tenantSlug={tenantSlug} seller={offer.seller} documents={offer.documents} />
        ) : (
          // A verification link names no seller while it has none, and says nothing in its place.
          preview && !verifying && <SellerMissing />
        )
      }
      title={
        // The button that leads here says the same in English, and another form in Polish.
        draft.extending ? <Trans context="page title">Buy more</Trans> : <Trans>Checkout</Trans>
      }
      back={
        <Link to={shop} className={linkClass}>
          <Trans>Back to the shop</Trans>
        </Link>
      }
      extra={
        // What is being ordered, in the color of a choice.
        <p className="text-heading text-mark">
          {type ? (
            type.name
          ) : draft.extending ? (
            <Trans>More for the order {firstNumber}</Trans>
          ) : (
            <Trans>Merch only</Trans>
          )}
        </p>
      }
      tabs={<StepsNav steps={steps} current={current} merchOnly={merchOnly} onGo={go} />}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-x-16">
        <div className="flex min-w-0 flex-col gap-6 lg:max-w-170 lg:flex-[999_1_32.5rem]">
          {verifying
            ? verification.notice
            : preview && (
                <PreviewNotice
                  unpublished={unpublished}
                  shopClosed={!shownOffer.open}
                  testing={testing}
                  moment={later && formatMoment(later, locale, timeZone)}
                />
              )}
          {removed.length > 0 && (
            <Notice>
              <Trans>
                This ticket type does not offer what you had chosen, so it was removed:{' '}
                {removed.join(', ')}.
              </Trans>
            </Notice>
          )}
          {dropped && (
            <Notice>
              <Trans>
                The shop no longer offers something you had chosen, so it was removed from your
                order. Check the order before you place it.
              </Trans>
            </Notice>
          )}
          {problem?.kind === 'ticket-type' && (
            <p className="text-destructive" role="alert">
              <Trans>
                This ticket type is not on sale now.{' '}
                <Link to={shop} className={linkClass}>
                  Choose another one in the shop.
                </Link>
              </Trans>
            </p>
          )}

          <h2 ref={heading} tabIndex={-1} className="text-section outline-none">
            {i18n._(stepName(current, merchOnly))}
          </h2>

          {gate ? (
            <div className="flex flex-col gap-3">
              <p>
                <Trans>
                  You can order without an account. With an account you find your orders in one
                  place.
                </Trans>
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button onClick={() => change({ asVisitor: true })}>
                  <Trans>Continue without an account</Trans>
                </Button>
                <Link to={loginPath(here)} className={cn(buttonVariants({ variant: 'outline' }))}>
                  <Trans>Sign in</Trans>
                </Link>
                {createAccount}
              </div>
            </div>
          ) : (
            <form id={formId} ref={form} onSubmit={next} noValidate className="flex flex-col gap-6">
              {current === 'holder' && (
                <HolderStep
                  offer={offer}
                  draft={draft}
                  issues={shownIssues}
                  accountEmail={account?.email ?? null}
                  change={change}
                  switchTicketType={switchTicketType}
                  kept={keptPaid}
                  keep={setKeptPaid}
                />
              )}
              {current === 'add-ons' && (
                <AddOnsStep
                  tenantSlug={tenantSlug}
                  offer={offer}
                  draft={draft}
                  ranOut={marked}
                  change={change}
                />
              )}
              {current === 'merch' && (
                <MerchStep
                  offer={offer}
                  draft={draft}
                  tenantSlug={tenantSlug}
                  ranOut={marked}
                  preorderDeadline={
                    offer.merchPreorderDeadline &&
                    formatDateTime(new Date(offer.merchPreorderDeadline), locale, timeZone, {
                      dateStyle: 'long',
                      timeStyle: 'short',
                    })
                  }
                  change={change}
                />
              )}
              {current === 'summary' && (problem?.kind === 'merch-only' || noMerchAlone) && (
                <p className="text-destructive" role="alert">
                  <Trans>
                    Merchandise cannot be ordered without a ticket now.{' '}
                    <Link to={shop} className={linkClass}>
                      Choose a ticket type in the shop.
                    </Link>
                  </Trans>
                </p>
              )}
              {current === 'summary' && problem?.kind === 'total-too-high' && (
                // Nothing of it ran out: it is all of it together that one order cannot hold.
                <p className="text-destructive" role="alert">
                  {i18n._(errorMessage('order.total-too-high'))}
                </p>
              )}
              {current === 'summary' &&
                problem &&
                !['ticket-type', 'merch-only', 'total-too-high'].includes(problem.kind) && (
                  <p className="text-destructive" role="alert">
                    <Trans>
                      Something you chose is no longer available. Go back to its step and change it.
                    </Trans>
                  </p>
                )}
              {current === 'summary' && !problem && !emptyMerchOnly && (
                <>
                  {newTotal !== null && (
                    <Notice>
                      <Trans>
                        The total of your order changed to {money(newTotal)}. Check it and place the
                        order again to confirm.
                      </Trans>
                    </Notice>
                  )}
                  <SummaryStep
                    offer={offer}
                    draft={draft}
                    tenantSlug={tenantSlug}
                    lines={lines}
                    totalMinor={totalMinor}
                    email={account?.email ?? draft.email.trim().toLowerCase()}
                    marked={tried.has('summary')}
                    changedConsents={changedConsents}
                    discount={discount}
                    joins={draft.extending?.number}
                    change={change}
                  />
                  {needsAccount && !wide && (
                    // On a phone it ends the summary, right above the bar whose sign-in stands
                    // in the place of the order. A wide screen says it in the card of the order.
                    <div className="flex flex-col items-start gap-3">
                      <AccountNeeded freeTicket={freeTicket} />
                      {createAccount}
                    </div>
                  )}
                  {tooLow && (
                    <p className="text-destructive" role="alert">
                      {i18n._(errorMessage('order.total-too-low'))}
                    </p>
                  )}
                  {nothingMore && tried.has('summary') && (
                    <p className="text-destructive" role="alert">
                      <Trans>Choose at least one add-on or item to order.</Trans>
                    </p>
                  )}
                  {unplaced && (
                    <p className="text-destructive" role="alert">
                      <Trans>We could not place the order. Check the summary and try again.</Trans>
                    </p>
                  )}
                </>
              )}
              {emptyMerchOnly &&
                (current === 'merch'
                  ? tried.has('merch')
                  : current === 'summary' && !noMerchAlone) && (
                  <p className="text-destructive" role="alert">
                    <Trans>Add at least one item to order.</Trans>
                  </p>
                )}
            </form>
          )}
        </div>
        <aside
          aria-label={t`Your order`}
          className="sticky bottom-0 z-10 -mx-(--page-gutter) flex flex-col lg:top-24 lg:bottom-auto lg:mx-0 lg:max-w-95 lg:flex-[1_1_20rem]"
        >
          {wide && (
            <h2 className="index-tab">
              <Trans>Your order</Trans>
            </h2>
          )}
          <div className="bg-background/95 lg:index-card flex items-center gap-3 border-t px-(--page-gutter) py-3 backdrop-blur-sm lg:flex-col lg:items-stretch lg:gap-4 lg:p-5 lg:backdrop-blur-none">
            {wide && current !== 'summary' && lines.length > 0 && (
              <ul className="flex flex-col gap-2 border-b pb-4 text-body">
                {lines.map((line, at) => (
                  // The lines of a cart come in one order, whatever is chosen.
                  <li key={at} className="flex justify-between gap-3">
                    <span>{lineName(line)}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {money(line.amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p aria-live="polite" className="text-heading min-w-0 flex-1 tabular-nums">
              <Trans>Total: {money(totalMinor)}</Trans>
            </p>
            {wide && askAccount && <AccountNeeded freeTicket={freeTicket} />}
            {!gate && (
              <div className="flex items-center gap-2 lg:flex-col-reverse lg:items-stretch">
                {backStep && (
                  <Button
                    type="button"
                    variant="outline"
                    className="px-0 max-lg:w-11 lg:px-4.5"
                    onClick={() => go(backStep)}
                  >
                    <BackIcon aria-hidden className="size-5 lg:hidden" />
                    <span className="sr-only lg:not-sr-only">
                      <Trans>Back</Trans>
                    </span>
                  </Button>
                )}
                {current !== 'summary' ? (
                  <Button
                    type="submit"
                    form={formId}
                    disabled={current === 'holder' && (bandBlocked || bandNotSold)}
                  >
                    <Trans>Next</Trans>
                  </Button>
                ) : problem || emptyMerchOnly || tooLow ? null : needsAccount ? (
                  // The order this visitor cannot place is placed once they sign in. Both lead
                  // back to this checkout, which the tab keeps for the account signed in to.
                  wide ? (
                    <div className="flex flex-col gap-2">
                      {signIn}
                      {createAccount}
                    </div>
                  ) : (
                    signIn
                  )
                ) : verifying ? (
                  <p className="text-muted-foreground text-body lg:text-center">
                    <Trans>The shop does not sell yet. Nothing can be ordered.</Trans>
                  </p>
                ) : preview && !testing ? (
                  // Only the organizers see the shop: the place of the order says what comes there.
                  <p className="text-muted-foreground text-body lg:text-center">
                    <Trans>
                      Buyers place their order here once the shop is open to them. Nothing can be
                      ordered now.
                    </Trans>
                  </p>
                ) : (
                  // Nothing to place while a part of the order cannot be had: the page says which.
                  <Button type="submit" form={formId} disabled={placing || discount.pending}>
                    {totalMinor > 0 ? (
                      <Trans>Order and pay</Trans>
                    ) : (
                      <Trans context="the button that places an order with nothing to pay">
                        Order
                      </Trans>
                    )}
                  </Button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </Page>
  )
}
