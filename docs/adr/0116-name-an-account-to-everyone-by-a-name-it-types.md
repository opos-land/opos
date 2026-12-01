# 0116. Name an account to everyone by a name it types

- Status: Proposed
- Date: 2026-11-30

## Context

The [public profile](../specs/0016-public-profile.md) named an account to everyone by its first
name, nickname and last name, each optional, in the order the account chose (N1-N5). Registration
asked for a first and a last name, so an account that never chose a nickname was shown to everyone,
on its profile and as a speaker in the programme, by its full name. The first and the last name
serve the conventions: the panel names the members and speakers of a tenant by them, and a
checkout fills the ticket holder's name in from them. One field served both purposes, and a person
who wanted to be known by a nickname alone had to leave their name out of the account the
conventions see.

Personal data is limited to what its purpose needs (GDPR, Article 5(1)(c)): showing a full name to
everyone needs no more than the account's own wish to be seen by it.

## Decision

- An account's public name is one text it types, optional; with none it is shown as "Anon". It
  stands as typed wherever the account is named to everyone.
- The first and the last name stay on the account for the conventions and the admins, and never
  stand in the public name. The role that answers the public routes cannot read them.
- Registration asks for the email address and the public name alone.
- The nickname and the order of the name go. The accounts there are start with no public name and
  are shown as "Anon" until they give one: their data is not carried over.
- The field is named "public name" in the interface, as the glossary term already is.

## Alternatives

- **Keep composing the public name from three parts.** It shows a full name to everyone by default
  and needs an order and quotation marks that every language renders its own way.
- **Name the field "nickname" or "pseudonym".** Both suggest an invented name; a person who wants
  to be seen by their real name would not know to type it there.
- **Name the field "display name".** It is the wording of software, not of the people who fill it
  in.
- **Carry the current public name over.** It would publish, as a typed name, a full name the
  account gave when registration asked for it for another purpose. Starting empty asks every
  account again.
- **Require a public name at registration.** It would add a field a visitor has to think about
  before having an account; "Anon" is a name that reveals nothing.

## Consequences

- Every account, a speaker too, is shown as "Anon" from the change until it gives a public name.
  An org who wants a speaker named in the programme asks the speaker to give one.
- The public routes, the profile and the programme read no first or last name, and a field added
  to their answers cannot reach them.
- An admin who clears a name clears the public name alone: the first and the last name are never
  public, so nothing a takedown concerns is left.
- The avatar's initials come from the public name.
- Rules N1-N6, T10 and A5 of the [public profile](../specs/0016-public-profile.md) say what was
  built first; the [public name](../specs/0017-public-name.md) says what replaces them.
