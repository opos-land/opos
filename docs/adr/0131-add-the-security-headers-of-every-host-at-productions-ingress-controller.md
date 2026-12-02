# 0131. Add the security headers of every host at production's ingress controller

- Status: Accepted
- Date: 2026-12-02

## Context

The frontends' Caddyfile sent HSTS for their own host alone, `X-Content-Type-Options`,
`Referrer-Policy` and a Content-Security-Policy with `frame-ancestors 'none'`. The API sent none of
these, and named Express in `X-Powered-By`. Production's load balancer passes TCP with the PROXY
protocol to Traefik, which ends TLS for the four hosts
([0119](0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md)),
so Traefik is the one place every answer of production passes.

## Decision

- A Traefik `headers` middleware stands before every router of production's ingress. For every
  host it writes, over what the workload sent:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains`, which binds every host under
    `opos.land`, Dev's included, to https;
  - `X-Frame-Options: DENY`, for the browsers that read no `frame-ancestors`;
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: strict-origin-when-cross-origin`;
  - `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, the camera left to the
    panel's scanner;
  - `Cross-Origin-Opener-Policy: same-origin`.
  It also takes away `X-Powered-By`.
- The frontends' Caddyfile sends the same headers, so Dev, where no such middleware stands, answers
  as production does. The Content-Security-Policy stays each frontend's own, since it names that
  frontend's origins.
- The domain is not submitted to the browsers' HSTS preload list.

## Alternatives

- **The load balancer.** Scaleway's load balancer passes TCP and does not read HTTP.
- **Each workload alone.** The API would need the headers in its code, and a new workload would
  start without them.
- **Preload.** Browsers would enforce https before the first visit, but leaving the list takes
  months; it can follow once every name under the zone has served https for a while.
- **`Cross-Origin-Resource-Policy`.** It would keep a webmail on another site from showing a
  picture the API serves in a mail.

## Consequences

- Every name under `opos.land`, now and later, must serve https with a valid certificate: a
  browser that has seen the zone refuses it over http for two years, with no way past the error.
- A page of OPOS cannot be shown in a frame, by another site or by OPOS itself.
- A page that needs a browser feature `Permissions-Policy` withholds, or a window that opens
  another site and keeps a handle on it, changes the middleware and the Caddyfile together;
  `scripts/k8s.test.mjs` keeps them equal.
