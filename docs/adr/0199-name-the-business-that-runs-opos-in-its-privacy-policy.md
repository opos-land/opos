# 0199. Name the business that runs OPOS in its privacy policy

- Status: Accepted
- Date: 2026-12-20

## Context

The GDPR asks a privacy policy to give the identity and the contact details of the controller
(Art. 13(1)(a)). The controller of an account's data and of what it does on the platform is the
business that runs OPOS, a sole trader's: its identity is a person's name, the name of the business
as registered, its address and its tax number (NIP). The privacy policy gave only a contact address,
and left the controller to a legal review
([PRODUCT.md, 10. Personal data and privacy](../PRODUCT.md#10-personal-data-and-privacy)).

[0027](0027-name-the-holders-of-roles-in-contributors-md.md) makes CONTRIBUTORS.md the one place in
the repository that names people, so that the documents name roles and stay true when a role changes
hands. The privacy page is code of the portal, and it cannot name a role where the law asks for a
legal person.

## Decision

- The privacy policy and the platform's terms name the business that runs OPOS: the person, the
  name of the business as registered, its address and its NIP, beside the contact address every
  page already gives.
- Those details live in one module of the portal, `operator.ts` of its landing feature, written as
  registered and never translated; a page that needs them imports them from there.
- This is the one exception to 0027: the documents, the records, the specs and the briefs keep
  naming roles, and CONTRIBUTORS.md keeps naming the holders of roles.

## Alternatives

- **A placeholder until the legal review.** The policy would stay without what Art. 13 asks first,
  while production already holds real accounts.
- **The details in the deployment's configuration.** They are shown on a public page either way, so
  keeping them out of the repository hides nothing, and every environment would need them set.
- **The details in CONTRIBUTORS.md.** A page of the portal cannot read it, and the file holds names
  only, no contact details.

## Consequences

- A change of the business that runs OPOS, or of its address, is a change of the portal's code and
  of this record's successor.
- AGENTS.md names this exception beside CONTRIBUTORS.md.
- The platform's terms name the same business from the same module, as the Electronic Services Act
  asks of a service provider (Art. 5).
