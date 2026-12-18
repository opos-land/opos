ALTER TABLE "payment_attempts" ADD COLUMN "sent_to_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- An order that went to review before the mark: its payment that sent it there is the first
-- confirmed whose money is with the convention, the first started of two confirmed at one moment.
-- A declined order went there too, and so did a settled one, which keeps why it needed review.
UPDATE "payment_attempts" pa SET "sent_to_review" = true
FROM (
  SELECT DISTINCT ON (a."order_id") a."id"
  FROM "payment_attempts" a
  JOIN "orders" o ON o."id" = a."order_id" AND o."tenant_id" = a."tenant_id"
  WHERE (o."review_cause" IS NOT NULL OR o."status" IN ('needs-review', 'declined'))
    AND a."confirmed_at" IS NOT NULL
    AND a."money_with" = 'convention'
  ORDER BY a."order_id", a."confirmed_at", a."created_at", a."id"
) reviewed
WHERE pa."id" = reviewed."id";--> statement-breakpoint
-- The application role marks it within its tenant, in the transaction that sends the order to
-- review, as it writes what a provider reports.
grant update (sent_to_review) on payment_attempts to opos_app;
