# 0201. Bind the legal documents in Polish under a summary in plain language

- Status: Accepted
- Date: 2026-12-21

## Context

The privacy policy and the platform's terms were pages of the portal written like any other screen:
each paragraph and each point a message of the catalogs, its English the source and its Polish a
translation of that one message
([localization](../ARCHITECTURE.md#localization)). The people who run OPOS approve both texts as
the texts in force ([0198](0198-name-the-business-that-runs-opos-in-its-privacy-policy.md)).

A legal document is approved, versioned and changed as one text. Split into messages, its Polish
follows the English sentence by sentence where a Polish legal text is drafted on its own; a changed
English sentence turns its Polish message missing, and the catalog check is satisfied by
translating that one sentence, which changes the approved text with no one reading the whole. Two
renderings of equal standing leave open which one binds where they differ, and the buyers and
users of OPOS are, for now, in Poland, where a consumer contract is written in Polish.

## Decision

- Each legal document of OPOS, the platform's terms and the privacy policy, is one Markdown file in
  Polish, in `apps/portal/src/features/landing/documents/`, and that text binds. It is approved
  and changed as a whole, never through the catalogs. The values it shares with the rest of the
  portal, the business that runs OPOS, the contact address and the day it is in force from, stand
  in it as named placeholders that the page fills, and a name with no value fails the page.
- The page shows the document in Polish in every interface language, marked as Polish for the
  browser and for assistive technology.
- Above it stands a short summary in plain language, in the reader's language, as messages of the
  catalogs like any other screen. It binds nothing, and its last sentence says so and names the
  Polish text below as the one in force, from its day.
- A translation of a document into English is later work
  ([#438](https://github.com/opos-land/opos/issues/438)).

## Alternatives

- **Each sentence a message, as before.** The reasons are the context's: a reviewed text cut into
  fragments, changed one fragment at a time, with no language that binds.
- **One whole file per document and language, now.** It is where the documents are going, but a
  translation is approved like the original and adds a second text to keep in step from the first
  day; until it is, a reader of English has the summary.
- **The summary inside the document.** A reader could not tell the words that bind from the words
  that explain them; the summary changes with the screens, the document only with its approval.

## Consequences

- AGENTS.md lets the two documents, and the tests that quote them, hold Polish.
- A change of a document's text changes its in-force day in
  [operator.ts](../../apps/portal/src/features/landing/operator.ts), and the summary when what it
  says no longer holds.
- A reader of English reads the binding text in Polish, or through the browser's own translation,
  until #438 is done.
- The page tests check each rule a law asks of the documents in the Polish text.
