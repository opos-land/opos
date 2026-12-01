# Edition FAQ

- Status: Implemented
- Domain owner: the team: an edition's questions are shown on the edition's page, part of the core
- Decisions: [0118](../adr/0118-hold-an-editions-faq-on-its-page-in-place-of-a-link.md)

## Goal

Visitors ask the organizers the same things before every edition: how to get in, what to bring,
whether they may come in costume, where to leave a bag. An edition answers them on its own page,
in the organizers' words, so that a visitor finds the answer where they already look and the
organizers stop answering it one message at a time. It completes the edition's page of step 5 of
the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)), where a placeholder
and a link to an address of the organizers' own hold the questions' place today.

It builds on the [edition's page](0014-edition-list-and-edition-page.md), which shows the
questions, and on [edition partners](0018-edition-partners.md), whose permission and menu folder
it shares ([0117](../adr/0117-show-an-editions-partners-before-the-cms.md)).

## Business rules

Every rule is the team's.

### The questions

| #   | Rule                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | An edition's FAQ is one list of questions. A question has its wording of 1 to 200 characters, an answer of 1 to 2000 characters and a place among the edition's questions. |
| Q2  | An org with edition page write access adds a question, changes it, moves it up or down, hides it, shows it again and deletes it. Deleting it asks first in a modal.        |
| Q3  | A new question stands last.                                                                                                                                                |
| Q4  | A hidden question stays in the panel as it was and is shown nowhere else.                                                                                                  |
| Q5  | An edition holds up to 50 questions.                                                                                                                                       |

### The answer

| #   | Rule                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | An answer is plain text: no markup is read from it and nothing in it is run. A line break stays a line break, and an empty line starts a new paragraph. |
| A2  | An http or https address in an answer becomes a link to itself, without the punctuation that closes the sentence after it. It opens in a new tab.       |
| A3  | Nothing is fetched from an address in an answer: no preview and no icon ([0026](../adr/0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)). |

### The edition's page

| #   | Rule                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | The edition's page shows its questions in their order, in a part of its own with a link to it among the links to the page's parts.                                     |
| D2  | An edition that shows no question has no such part and no link to it.                                                                                                  |
| D3  | Each question shows its wording and opens to its answer; all are closed when the page opens, and each opens and closes by itself, with the keyboard as with a pointer. |
| D4  | The footer of the edition's shop links to the questions on the edition's page while the edition shows one, and says nothing of them while it shows none.               |

### The panel

| #   | Rule                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The edition's menu holds FAQ in its folder Edition page, after Partners, for an org with edition page read access.                                                  |
| N2  | The list shows the questions in a table in the order the edition's page shows them, hidden ones too, each with the start of its answer; it says when there is none. |
| N3  | A question is added and changed on a page of its own ([0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md)); moving and hiding stay in its row.     |

### The permission

| #   | Rule                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | The questions are guarded by the permission of the edition's page, as the partners are; no new permission ([0117](../adr/0117-show-an-editions-partners-before-the-cms.md)). |

### The shop's FAQ address

| #   | Rule                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | An edition no longer sets the address of an FAQ of its own: the questions on its page take the place of that address, in the shop's footer too. |

### The glossary

| Term         | Meaning                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------- |
| **question** | a question visitors ask an edition's organizers, with their answer, on the edition's page |

Polish renders it "pytanie".

## Shape

### Tables

| Table               | Level   | Holds                                                                       |
| ------------------- | ------- | --------------------------------------------------------------------------- |
| `edition_questions` | edition | `question`, `answer`, `position` among the edition's questions, `hidden_at` |

`edition_shops` loses `faq_url`.

### Routes

Tenant routes:

| Route                                                 | Needs             | Refuses with             |
| ----------------------------------------------------- | ----------------- | ------------------------ |
| `GET /editions/{editionId}/questions`                 | editionPage>=read |                          |
| `POST /editions/{editionId}/questions`                | editionPage=write | `question.limit-reached` |
| `PATCH /editions/{editionId}/questions/{questionId}`  | editionPage=write | `request.not-found`      |
| `DELETE /editions/{editionId}/questions/{questionId}` | editionPage=write | `request.not-found`      |

A question not found in the edition of the path answers `request.not-found`, as any unknown
address does. The list answers every question, hidden ones too, in their order. A change of a
question's place names its new place among the edition's questions, and the others move up or
down to keep the list without a gap.

`PATCH /editions/{editionId}/shop` no longer takes `faqUrl`, and neither it nor the shop's offer
answers it.

Public routes, without sign-in:

| Route                                                         | Does                                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /public/tenants/{slug}/editions/{editionSlug}/questions` | the questions a published edition shows, in their order: each one's wording and answer |

### Screens

The panel, under the edition:

| Screen         | At                                     | Holds                                                                                |
| -------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| FAQ            | `/<convention>/editions/<edition>/faq` | N2, moving and hiding a question in its row, and the way to add one                  |
| a new question | `…/faq/new`                            | its wording and answer, with how paragraphs and links are written; then its own page |
| a question     | `…/faq/<question>`                     | the same; hiding, showing and deleting it                                            |

The shop's settings lose the FAQ address.

The portal: the edition's page shows its questions where the placeholder stands (D1-D3), and the
shop's footer links to them (D4).

### Seed

A demo edition gets six questions in Polish, one of them hidden, one answer with two paragraphs
and one with an address. The demo orgs that hold the programme of an edition get questions there
too. The seed sets no FAQ address of a shop.

## Tenant isolation and permissions

- `edition_questions` is an edition table under RLS, with its own `tenant_id` and `edition_id`,
  pointing at `editions (id, tenant_id)`; an edition goes with its questions.
- The application role updates a question's wording, answer, place and hidden time alone: a
  question never moves to another edition.
- A question named in a path is found inside the edition of the path: one of another edition
  answers as not found, as one that does not exist.
- The public read opens the tenant from its slug and answers a published edition of a convention
  not suspended alone, and only the questions it shows.
- Every route at `write` judges its actor again under the tenant's write lock
  ([0008](../adr/0008-serialize-the-writes-of-a-tenant.md)); a change of order locks the rows it
  renumbers.

## Tests

Integration, in `packages/db/test`:

- RLS on `edition_questions`, in `covered`; an insert with another tenant's identifier refused; a
  question of another tenant's edition refused.
- `verify` fails on each new privilege, each broken once; the seed, run twice, changes no row
  count.

Integration, in `apps/api/test`:

- Every route against every actor of the permission matrix, with `editionPage` at each level; the
  programme and the tickets at write grant none of it.
- Order: a new question stands last; moving and deleting leave no gap.
- The limit of Q5; a wording over 200 characters and an answer over 2000 refused, and empty ones.
- The public read: an unpublished edition, a suspended convention and a hidden question are
  absent; the answer holds the fields of its schema alone.
- The shop: `faqUrl` is neither taken nor answered.

Unit and screen tests in the panel and the portal: the menu entry by permission, the list and its
empty state, the modal of Q2, the paragraphs and links of A1-A2 with the punctuation after an
address, the part and its link absent with no question (D2), the shop's footer of D4.

End to end, in `e2e`: an org adds a question with an address in its answer, and a visitor opens it
on the edition's page and sees the link.

## Out of scope

- Groups of questions under headings; a question copied from an earlier edition; questions a
  convention shares among its editions.
- Formatting beyond paragraphs and links: bold, lists, headings, Markdown or HTML.
- A search among the questions, and questions sent by visitors.
- Marking the questions up for search engines.
- The rest of an edition's website content: the CMS ([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)).
