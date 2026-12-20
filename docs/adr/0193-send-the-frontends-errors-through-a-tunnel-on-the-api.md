# 0193. Send the frontends' errors through a tunnel on the API

- Status: Accepted
- Date: 2026-12-20

## Context

The portal, the panel and the admin application report their errors to the error tracker
([0192](0192-track-errors-with-bugsink-in-the-cluster.md)), which no host routes to. The frontends
talk to the API alone ([0004](0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)),
their CSP lets them connect to their own origin, the API's and the maps' tiles, and the portal
loads nothing from another origin outside the consent banner
([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)).

The API's origin rules refuse the portal any route the contract does not mark `portal`, so that a
flaw in a page of the portal cannot act as the org signed in
([0161](0161-share-one-session-between-the-portal-and-the-panel-and-keep-the-portals-origin-to-its-own-routes.md)),
and refuse the admin application all but the admin routes and a few of the account's own
([0030](0030-guard-admin-access-with-its-own-role-application-and-second-factor.md)). The SDK
sends an envelope as `text/plain`, which the API refuses with `415`.

## Decision

- The SDK of each frontend sends through its `tunnel` option to `POST /errors/{app}` on the API,
  `app` being `portal`, `panel` or `admin`. The browser holds no address or key of the tracker:
  the API sets the project's DSN.
- The route is outside the contract, like the payment providers' notifications. It reads no
  cookie and no `Authorization`, so it acts as no one, and it answers the browser nothing of what
  the tracker said. It answers `403` to a request whose `Origin` is missing or is not its
  application's own, since the SDK of a browser always sends one.
- It takes `text/plain` and `application/x-sentry-envelope` up to 200 KiB, past the JSON-only
  rule. It keeps only the envelope's `event` items whose payload is a JSON object, scrubs each as
  the API scrubs its own, and forwards them. Each IP address has a limit of its own on it, apart
  from the default one.
- **It is the one route outside the contract the portal's origin reaches**, and `/errors/admin` is
  added to the routes the admin application's origin reaches. The portal reaches only
  `/errors/portal`, the admin application only `/errors/admin`.

## Alternatives

- **Sending straight to the tracker.** It would need a public host, a CSP and an exception to
  0026 for another origin, and the tracker would face the internet.
- **A route in the contract.** The contract's routes take and answer JSON through oRPC; an
  envelope is lines of JSON that must reach the tracker as sent, so a contract route would only
  wrap the same handler and put it in the API's public documentation.
- **Marking the route `portal` in the contract's sense.** The mark says a screen of the portal
  calls a route of the API's own; the tunnel is called by the SDK on every screen of three
  applications, and the test of the portal's routes reads the contract alone.

## Consequences

- What 0161 guards holds: a flaw in a page of the portal reaches through this route only the
  tracker, as no one, and writes there only scrubbed events.
- Anyone can post an event to the tunnel, as to any tracker's public DSN. What bounds the noise is
  the per-address limit, the size limit and the tracker's own quotas per project. Since anyone can
  open an issue in a frontend's project, a new issue there alerts no one: the operators read them
  with `mise run errors`, and only the API's new issues, a regression and an unmuting alert them.
- Without the tracker's DSNs, as on a developer's machine, the route answers and forwards nothing.
