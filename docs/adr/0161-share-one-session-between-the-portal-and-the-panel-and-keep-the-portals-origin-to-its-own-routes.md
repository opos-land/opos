# 0161. Share one session between the portal and the panel, and keep the portal's origin to its own routes

- Status: Accepted
- Date: 2026-12-11

## Context

The API kept a pair of session cookies per application, chosen by the request's `Origin`
([0004](0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)): an account signed in
to the panel was a stranger in the portal until it signed in there too. An org who opened the
preview of its edition from the panel met a sign-in form first
([0136](0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)).

The two pairs kept less apart than they seemed to. Only the admin application's origin was held
to a list of routes
([0030](0030-guard-admin-access-with-its-own-role-application-and-second-factor.md)); the portal's
origin reached every route of the panel, and a route asks only what the account may do. So the
session of an org signed in to the portal already carried the org's whole power there, and the
separate pair protected only an org who never signed in to the portal.

The portal is the weaker of the two origins: it shows what conventions write, and it alone may
run a tracker, with the visitor's consent
([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)). The panel shows
attendees' data and runs none.

## Decision

- The portal and the panel share one session, a single pair of cookies on the API's host: an
  account signed in to one is signed in to the other, and signing out of one signs the browser
  out of both. The admin application keeps its own pair, its own origin and its own list of
  routes.
- The portal's origin reaches only the routes the contract marks `portal`, the ones a screen of
  the portal calls. Any other route answers it `403` `request.origin-denied` before any guard,
  with or without a session. The panel's origin reaches every route of both.
- A route is kept from the portal unless marked. It takes the mark when a screen of the portal
  starts to call it, and the mark is named in a list a test compares with the contract, so that
  it is never added in passing.
- To the portal's origin a sign-in is recent only when it was made in the portal. The routes that
  change an account's credentials or delete it are the portal's too, since an attendee has no
  other application, and they ask for a sign-in younger than 5 minutes; the token of the shared
  session says when the sign-in was made and not where. So the API records, in a cookie of its
  own beside the pair, the application of the browser's last sign-in with its session and its
  time, and to the portal's origin a sign-in is recent only when the record names the portal,
  the session of the request and that very sign-in. A record of another account's sign-in, or of
  an earlier one of the same session, counts for nothing. The panel's origin takes a sign-in
  made in either.

The rules are in [ARCHITECTURE.md, Sessions and sign-in](../ARCHITECTURE.md#sessions-and-sign-in).
This changes one line of 0004, the pair per application; the rest of it stands.

## Alternatives

- **A pair per application, as before.** An org signs in twice, and the portal's origin still
  reaches the panel's routes for everyone signed in to both.
- **One session, with no limit on the portal's origin.** The least code, but a flaw in a page of
  the portal, or a tracker's script, would then act as every org signed in to the panel, not only
  as those who signed in to the portal too.
- **A pair per application, with the limit on the portal's origin.** The safest, and the limit
  alone was worth adding; but once the portal's origin opens nothing of the panel, the second
  sign-in protects nothing more and only costs the org a form.
- **A sign-in passed from one application to the other through a redirect.** A flow of its own,
  with a token in an address, to reach what one pair of cookies on the API's host gives.
- **A list of the portal's routes in the API, as the admin application has.** The admin
  application calls six routes outside `/admin`; the portal calls dozens, across most modules, and
  a list of paths apart from the routes would fall behind them. The mark sits on the route.
- **Marking every route for one application or the other.** Nothing is gained from holding the
  panel, the stronger origin, away from the routes of the portal.
- **A recent sign-in that counts wherever it was made.** An org fresh from the panel's sign-in
  would open, for 5 minutes, the change of its password and of its second factor to a page of
  the portal: the one power of the panel the limit on the origin would have left there.
- **The password or the code in the request that changes a credential.** It needs no record of
  where the sign-in was made, but an account that signs in with Google has no password to send,
  and every screen that asks to sign in again would change.
- **The credential routes for the panel alone.** An attendee has only the portal.

## Consequences

- An org who opens the portal from the panel is signed in there, and sees the preview of its
  edition with no form.
- A flaw in a page of the portal reaches no route of the panel. What it reaches is what the
  portal's own screens do for the account signed in: its profile and its orders, the names of the
  conventions it is a member of with its role in each, the previews its memberships open, and the
  sign-in and the sign-out, which now act on the panel's session too. For an org signed in to
  both that is less than before; an org who never signed in to the portal is now signed in
  there, with that much within the portal's reach and no more.
- An org who comes to the portal from the panel and changes its password, its two-factor
  authentication or deletes its account there is asked to sign in again first, even a moment
  after signing in to the panel. The other way round it is not.
- A screen of the portal that needs a new route marks it and names it in the list;
  `apps/portal/src/app/api-routes.test.ts` fails on a call to a route without the mark, which the
  browser would otherwise meet as a `403`.
- Signing out in one application ends the session of the other, which learns of it at its next
  request, not at once: the applications are on different origins and tell each other nothing.
- The cookies have new names, so every browser signed in when this is released is signed out
  once, and its account signs in again. The cookies under the old names are read by nothing and
  expire by themselves, and the sessions they held are not ended: no page reads those cookies,
  and each session lasts in Supabase Auth until it expires unused.
- A test of the API that speaks as a browser sends the panel's `Origin`, which reaches every
  route; a test of the limit sends the portal's.
