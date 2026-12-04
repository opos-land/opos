# 0142. Answer the mail routes in a time no address sets

- Status: Accepted
- Date: 2026-12-04

## Context

Sign-up, resending a confirmation and a password reset answer alike for any email address, so
that they tell nobody whether an address has an account. Their time told it all the same.
Supabase Auth calls the send-email hook only for an address it knows, and the hook answered once
SMTP had sent the email, a new connection and a whole session of it; a reset of a known address
took hundreds of milliseconds longer than one of an unknown address, and a sign-up of a new
address longer than one of an address already confirmed.

## Decision

- The send-email hook answers once the email is on its way, not once it is sent. A failed send is
  logged and not reported to Supabase Auth; a process that stops waits for the sends under way.
- Sign-up, resending and a password reset answer no sooner than a second after the request,
  whatever Supabase Auth did with it.

## Alternatives

- **A floor alone, with the hook as it was.** The floor would have to outlast the whole SMTP
  deadline of four seconds, on every sign-up and reset.
- **Keep the hook's emails in an outbox, as orders keep theirs.** The outbox of orders is a
  tenant's, and an email of the hook carries the token of its link, which the API stores nowhere.

## Consequences

- A failed send of a confirmation or a reset reaches the log alone; the person sees the same
  answer as before, which already did not tell a failed send apart, and asks for the link again.
- An email under way when a process is killed, not stopped, is lost.
- The three routes take a second each.
