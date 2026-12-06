# 0152. Carry a token after the hash, never in a path or a query

- Status: Accepted
- Date: 2026-12-05

## Context

Production's ingress controller writes an access log of every request, which goes to Cockpit with
the pods' logs and is kept there for 14 days. Each line holds the request's path with its query;
the headers are left out. Three links carried a token that opens something in their query:

- the link of a confirmation, password reset or email change email, whose token hash signs its
  account in until it is spent or its hour runs out;
- the link of an organizer invitation, whose token is a signed JWT that anyone can read, naming the
  invitee's email address and the convention, valid for seven days; the panel's request for its
  preview sent it in the query again;
- the address a payment provider sends the buyer back to, whose token opens the order's result page
  for 24 hours.

So anyone who could read the logs could reset another person's password, and the logs held email
addresses. The order link and the scanner's pairing code already travelled after the `#`
([0063](0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md),
[0059](0059-pair-a-scanner-with-a-code-and-know-it-by-a-token.md)), and the scanner's token and the
API's result token in a header.

## Decision

- A token that opens anything travels after the `#` of a link, in a header or in the body of a
  request, never in a path or a query. The browser never sends what follows the `#`.
- The email links, the invitation link and the address a payment provider returns the buyer to
  carry their tokens after the `#`. A page reads its token from there alone, and a token in the
  query opens nothing.
- A page drops the token from the address once it no longer needs it there: the invitation and the
  result page once they have kept it, the confirmation page once its link is spent.
- The invitation preview takes its token in the body of a `POST`.
- The one exception is the `code` of a Google sign-in, which the OAuth protocol puts in the query of
  the callback. It is useless without the PKCE verifier, which stays in the API's cookie.

The rule is in [ARCHITECTURE.md, API conventions](../ARCHITECTURE.md#api-conventions).

## Alternatives

- **Dropping the path from the access log.** One setting, but it hides only the ingress's copy:
  the token stays in the browser's history and in a copied link, and debugging loses which address
  was asked for.
- **Redacting the query in the log.** The ingress controller cannot remove part of a field, and a
  filter in the log shipper would need to know every name a token goes by.
- **Turning the access log off.** It is the one record of what reached the cluster, and production
  needs it.

## Consequences

- No access log, history entry or copied address holds a token. A test of each link refuses a
  token in the query.
- `GET /invitations/preview` is gone: the preview is `POST /invitations/preview`, a change to the
  contract that breaks its consumers.
- Links sent before the change, in the query, open nothing. A confirmation link is asked for again,
  an invitation is sent again, and a buyer who paid sees their orders in their account or through
  the order link of their email.
- A payment provider must keep the `#` of the return address when it sends the buyer back; one
  that drops it returns the buyer, in another tab than the one that paid, to a result page that
  opens nothing.
