# 0108. Offer the portal's language choice to a visitor in the footer and to an account on its page

- Status: Accepted
- Date: 2026-11-28

## Context

Every screen of the panel, the portal and the admin application offered a language switcher beside
the theme toggle of its header, signed in or not, and the account page kept its own choice of a
language ([0092](0092-show-polish-until-a-language-is-chosen.md)). The team designs the portal's
interface itself
([0105](0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md)), and it
took the language choice out of the portal's header and asked for it among the account's options.
An account's language is already one of them. A visitor has no account page, and a visitor left
with no choice is what 0092 turned down.

## Decision

- The portal's header offers no choice of a language.
- A signed-in account of the portal changes its language on its account page, and nowhere else in
  the portal.
- A visitor of the portal chooses in the footer of every screen, and the choice stays in the
  browser as before. A session that still waits for its second factor is a visitor's there.
- The panel and the admin application keep the switcher of their header on every screen.
- Everything else 0092 decided holds.

## Alternatives

- **No choice for a visitor of the portal.** It is what the request says to the letter, but the
  reasons of 0092 hold: no visitor could read a convention's page or the forms of sign-up and
  sign-in in English.
- **The footer's choice for an account too.** One setting of the account would be changed in two
  places of the portal, and every screen would carry a control for a choice an account makes once.
- **The same in the panel and the admin application.** The team has designed the portal's frame
  alone so far, and the admin application has no account page to hold the choice.

## Consequences

- A visitor from abroad finds the choice at the foot of the page instead of its top. A globe marks
  it for a visitor who reads none of the page.
- An account that sees a language it does not read, as one with no language of its own does after
  a visitor chose English, changes it on the account page, behind a link named in that language.
- The portal's switcher writes nothing on the server any more, so it tells no outcome in a
  notification.
- The e2e scenario of a visitor's language chooses it in the footer.
