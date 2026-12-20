-- A ticket type's notice and its kind (docs/specs/0033-ticket-type-notice.md) change with the rest
-- of what its screen sets.
grant update (notice, notice_kind) on ticket_types to opos_app;
