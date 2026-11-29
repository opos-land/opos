-- The list of editions on the portal's home page tells where a coming edition's ticket sales
-- stand from one read across tenants, in place of a transaction of every listed edition's
-- tenant. This is the one cross-tenant read of what a tenant sells and of what its orders hold:
-- it reads only what the state of a ticket type in the shop's offer depends on, of published
-- editions of tenants that are not suspended, and answers the summary of an edition alone.
-- No name, description, perk, supporter price or offer of a ticket type, nothing of an add-on,
-- of merchandise or of a discount code, and of an order only whether it holds places.

-- Whether the shop was opened: a closed shop's ticket sales have not started.
grant select (opened_at) on edition_shops to opos_app_global;
--> statement-breakpoint

-- A ticket type's sale window, capacity, and whether it is hidden or shown outside its window.
grant select (id, tenant_id, edition_id, capacity, sale_starts_at, sale_ends_at,
  shown_outside_sale_window, hidden_at) on ticket_types to opos_app_global;
--> statement-breakpoint

-- The price tiers of a ticket type: the price in force is told from them.
grant select (tenant_id, ticket_type_id, amount_minor, starts_at, ends_at)
  on ticket_type_price_tiers to opos_app_global;
--> statement-breakpoint

-- How many places of a ticket type orders hold, which tells one that ran out: the quantity of a
-- line that names a ticket type, and whether its order holds.
grant select (tenant_id, order_id, ticket_type_id, quantity) on order_lines to opos_app_global;
--> statement-breakpoint
grant select (holds) on orders to opos_app_global;
