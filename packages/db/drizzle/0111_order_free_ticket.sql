ALTER TABLE "orders" ADD COLUMN "free_ticket" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The orders of the shop placed before the column, whose ticket was at a price of zero or came
-- with the whole order to nothing to pay. A ticket a code took whole off beside merchandise left
-- to pay cannot be told from what an order keeps, and stays unmarked. Only an order on an
-- account is marked, which the account's limit counts: a visitor's order still awaiting its
-- payment is no account's free ticket when it is attached later. A manual order is nobody's
-- account's and is left as it is, and so is an order with no age band, which the check below
-- refuses a free ticket.
UPDATE "orders" o SET "free_ticket" = true
WHERE o."manual_reason" IS NULL
  AND o."age_band" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "order_accounts" a WHERE a."order_id" = o."id")
  AND EXISTS (
    SELECT 1 FROM "order_lines" l
    WHERE l."order_id" = o."id" AND l."tenant_id" = o."tenant_id" AND l."kind" = 'ticket'
      AND (l."amount_minor" = 0 OR o."total_minor" = 0)
  );--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_free_ticket" CHECK (not "orders"."free_ticket" or "orders"."age_band" is not null);
