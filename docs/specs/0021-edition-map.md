# Edition map

- Status: Implemented
- Domain owner: the team: an edition's venue and the way to it are shown on the edition's page,
  part of the core
- Decisions: [0129](../adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md),
  [0130](../adr/0130-set-the-venue-and-the-way-to-it-on-the-editions-map-page.md)

## Goal

A visitor who bought a ticket next asks how to get there: which tram stops nearby, where to park,
which door to go in by, where the ticket desk and the sleeping room are. An edition answers it on
its own page, on a map, in the organizers' words, and leads the visitor's phone to the venue in
one press. It completes the edition's page of step 5 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)), where a placeholder holds the
place of the way to the venue today.

It builds on the [edition's page](0014-edition-list-and-edition-page.md), whose venue it moves to
a page of its own, and on [edition partners](0018-edition-partners.md), whose permission and menu
folder it shares ([0117](../adr/0117-show-an-editions-partners-before-the-cms.md)).

## Business rules

Every rule is the team's.

### The venue

| #   | Rule                                                                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | An edition's venue is the name of the place, its address, its city, its point on a map and a note on getting there of up to 300 characters, each optional.                                                                                                                                     |
| V2  | An org with edition page write access sets the venue and clears it, on the edition's map page; the edition's settings and the form of a new edition no longer hold it.                                                                                                                         |
| V3  | A point is set by a press on the map, which fills its latitude and longitude; nobody types them. The map sets or changes a point only after its button asks for it, once, and the button or Escape cancels. With the keyboard, the arrows move the map and Enter sets the point at its centre. |
| V4  | Nothing looks an address up: the point is where the org pressed.                                                                                                                                                                                                                               |

### The travel options

| #   | Rule                                                                                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | A travel option has a kind (metro, tram, bus, train, car park, bike racks or route), a name of 1 to 100 characters, a place among the edition's travel options and, optionally, a description of up to 200 characters and the minutes of the walk to the venue, 1 to 120. |
| T2  | A metro, tram, bus or train option names up to 12 lines, each 1 to 10 characters; the other kinds name none.                                                                                                                                                              |
| T3  | A travel option other than a route may have a point on the map, set as V3 says. A route has none: it is the way from a place visitors know, such as a station.                                                                                                            |
| T4  | An org with edition page write access adds a travel option, changes it, moves it up or down and deletes it. Deleting it asks first in a modal. A new one stands last.                                                                                                     |
| T5  | An edition holds up to 30 travel options.                                                                                                                                                                                                                                 |

### The spots

| #   | Rule                                                                                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | A spot has a kind (entrance, ticket desk, information, building, sleeping room, food, first aid or other), a name of 1 to 100 characters, a point on the map, set as V3 says, and a place among the edition's spots. |
| S2  | A spot may have a description of up to 200 characters and its opening hours, as text of up to 100 characters.                                                                                                        |
| S3  | An org with edition page write access adds a spot, changes it, moves it up or down and deletes it. Deleting it asks first in a modal. A new one stands last.                                                         |
| S4  | An edition holds up to 30 spots.                                                                                                                                                                                     |

### The edition's page

| #   | Rule                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | The part Getting there shows the venue, its note, the travel options in their order, the public transport and the routes apart from the car parks and the bike racks, and the spots in their order with their opening hours. |
| D2  | Its map shows the venue's point and the points of the travel options and of the spots, each kind with its own mark, a travel option outlined and a spot filled.                                                              |
| D3  | Choosing a travel option or a spot in the list marks its point on the map and choosing a point marks its entry in the list; the mark of a choice is the colour of a choice.                                                  |
| D4  | While the venue has a point, the part leads to the directions of Google Maps to it, which a phone opens in its own map application, and to the point on OpenStreetMap. Both are links: nothing is loaded from them.          |
| D5  | An edition with no venue, no travel option and no spot has no such part and no link to it. One whose venue has no point and none of whose entries has one shows no map.                                                      |
| D6  | The map draws no way to walk or drive: nothing computes a route.                                                                                                                                                             |

### The panel

| #   | Rule                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The edition's menu holds Map in its folder Edition page, after FAQ, for an org with edition page read access.                                                                   |
| N2  | The map page shows the venue's form beside a map of every point of the edition, and the travel options and the spots each in a table in their order, saying when there is none. |
| N3  | A travel option and a spot are added and changed on pages of their own ([0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md)); moving stays in the row.         |
| N4  | The map of a travel option's or a spot's page starts at its point, else at the venue's, else over central Europe; the edition's other points show on it, dimmed.                |

### The permission

| #   | Rule                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | The venue, the travel options and the spots are guarded by the permission of the edition's page; no new permission. Settings access no longer opens the venue. |

### The glossary

| Term              | Meaning                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **travel option** | a way to reach an edition's venue: a stop or station with its lines, a car park, bike racks or a route from a place visitors know |
| **spot**          | a place at or by an edition's venue that its map shows: an entrance, the ticket desk, another building, a sleeping room           |

Polish renders them "dojazd" and "punkt"; the venue's point on a map is then rendered "położenie",
so that "punkt" means a spot alone.

## Shape

### Tables

| Table                    | Level   | Holds                                                                                          |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------------- |
| `editions`               | tenant  | gains `venue_note`                                                                             |
| `edition_travel_options` | edition | `kind`, `name`, `lines`, `walk_minutes`, `description`, `latitude` and `longitude`, `position` |
| `edition_spots`          | edition | `kind`, `name`, `description`, `opening_hours`, `latitude` and `longitude`, `position`         |

A point is whole: both coordinates or neither, in their ranges, as the venue's already is.

### Routes

Tenant routes:

| Route                                                          | Needs             | Refuses with                  |
| -------------------------------------------------------------- | ----------------- | ----------------------------- |
| `PUT /editions/{editionId}/venue`                              | editionPage=write |                               |
| `GET /editions/{editionId}/travel-options`                     | editionPage>=read |                               |
| `POST /editions/{editionId}/travel-options`                    | editionPage=write | `travel-option.limit-reached` |
| `PATCH /editions/{editionId}/travel-options/{travelOptionId}`  | editionPage=write | `request.not-found`           |
| `DELETE /editions/{editionId}/travel-options/{travelOptionId}` | editionPage=write | `request.not-found`           |
| `GET /editions/{editionId}/spots`                              | editionPage>=read |                               |
| `POST /editions/{editionId}/spots`                             | editionPage=write | `spot.limit-reached`          |
| `PATCH /editions/{editionId}/spots/{spotId}`                   | editionPage=write | `request.not-found`           |
| `DELETE /editions/{editionId}/spots/{spotId}`                  | editionPage=write | `request.not-found`           |

`POST /editions` and `PATCH /editions/{editionId}` no longer take the venue; the edition they
answer still holds it, with its note. A change of place names the new place among the edition's
travel options or spots, and the others move to keep the list without a gap. Lines on a kind that
names none, and a point on a route, are refused as invalid.

Public routes, without sign-in:

| Route                                                             | Does                                                                    |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `GET /public/tenants/{slug}/editions/{editionSlug}`               | as before, and the venue's note                                         |
| `GET /public/tenants/{slug}/editions/{editionSlug}/getting-there` | the travel options and the spots of a published edition, in their order |

### Screens

The panel, under the edition:

| Screen              | At                                     | Holds                                                                   |
| ------------------- | -------------------------------------- | ----------------------------------------------------------------------- |
| Map                 | `/<convention>/editions/<edition>/map` | N2: the venue's form and map, the two tables with moving in their rows  |
| a new travel option | `…/map/travel-options/new`             | its kind, name, lines, walk, description and point; then its own page   |
| a travel option     | `…/map/travel-options/<travelOption>`  | the same, and deleting it                                               |
| a new spot          | `…/map/spots/new`                      | its kind, name, description, opening hours and point; then its own page |
| a spot              | `…/map/spots/<spot>`                   | the same, and deleting it                                               |

The edition's settings and the form of a new edition lose the venue.

The portal: the part Getting there of the edition's page (D1-D6), where the placeholder stands.

### Seed

A demo edition gets a venue with a point and a note, six travel options in Polish (a tram stop, a
bus stop, a station, a route from the main station, a car park and bike racks, the route with no
point) and four spots, two with opening hours. The demo orgs that hold the programme of an
edition get a venue and a few entries there too.

## Tenant isolation and permissions

- `edition_travel_options` and `edition_spots` are edition tables under RLS, each with its own
  `tenant_id` and `edition_id`, pointing at `editions (id, tenant_id)`; an edition goes with them.
- The application role updates the fields of an entry and its place alone: an entry never moves
  to another edition.
- An entry named in a path is found inside the edition of the path: one of another edition
  answers as not found, as one that does not exist.
- The venue's route writes the venue's columns of `editions` alone, judged by `editionPage`;
  `PATCH /editions/{editionId}` writes them no more.
- The public read opens the tenant from its slug and answers a published edition of a convention
  not suspended alone.
- Every route at `write` judges its actor again under the tenant's write lock
  ([0008](../adr/0008-serialize-the-writes-of-a-tenant.md)); a change of order locks the rows it
  renumbers.
- The read across tenants for the home page
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) is not touched.

## Tests

Integration, in `packages/db/test`:

- RLS on both tables, in `covered`; an insert with another tenant's identifier refused; an entry of
  another tenant's edition refused.
- The checks: a half point, a point out of range, lines on a car park, a point on a route.
- `verify` fails on each new privilege, each broken once; the seed, run twice, changes no row
  count.

Integration, in `apps/api/test`:

- Every route against every actor of the permission matrix, with `editionPage` at each level;
  settings at write sets the venue no more, and the programme and the tickets grant none of it.
- Order: a new entry stands last; moving and deleting leave no gap.
- The limits of T5 and S4, and every length of T1, T2, S1, S2 and V1 at its bound and past it.
- The public read: an unpublished edition and a suspended convention are absent; the answer holds
  the fields of its schema alone.

Unit and screen tests in the panel and the portal: the menu entry by permission; a press on the
map filling the point, and Enter at the centre; the tables and their empty states; the modals of
T4 and S3; the groups of D1; the choice of D3 both ways; the links of D4 present only with a point;
the part and its link absent under D5.

End to end, in `e2e`: an org sets the venue's point by pressing the map and adds a tram stop with
its lines, and a visitor sees both on the edition's page and chooses the stop.

## Out of scope

- What is around the venue: hotels, food, shops ("in the area").
- A plan of the venue's floors and halls.
- A route drawn on the map, and looking an address up, or a point up from an address.
- Travel options or spots copied from an earlier edition, or shared by a convention's editions.
- Hiding an entry while keeping it.
- The rest of an edition's website content: the CMS ([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)).

