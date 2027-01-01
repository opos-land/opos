# 0216. Offer portal notices with optional email for programme changes

- Status: Proposed
- Date: 2027-01-01

## Context

A like adds an occurrence to a personal schedule. The [change rules](../briefs/0004-programme-across-convention-scales.md#48-notifications)
require a separate choice for reminders. Some attendees keep the portal open during the
convention. Others need a way to receive a change while away from it. Organisers need to
see outstanding work without learning who liked an item or how to contact them.

## Decision

For each liked occurrence offer three settings in MVP 1. Start with reminders off.
An attendee can choose a private notice in OPOS or the same notice in OPOS and an email
to their account address. The portal and email have independent delivery outcomes.
Public changes and the personal schedule remain available regardless of this choice.
Removing a like clears its reminder. Restoring the like does not restore the reminder.

## Alternatives

- Portal alone requires returning to OPOS to see a change.
- Email alone leaves no personal notice in the plan.
- Sending both for every opt-in prevents an attendee from keeping reminders in OPOS alone.

## Consequences

[P6](../specs/0041-published-programme-changes-and-handover.md#personal-change-notices)
must check each channel at publication and again at dispatch. A failed email cannot
remove or duplicate the portal notice. Only the API's mail path resolves the destination.
Organisers see aggregate outcomes. Push and partner delivery remain outside MVP 1.
Implementation awaits acceptance.
