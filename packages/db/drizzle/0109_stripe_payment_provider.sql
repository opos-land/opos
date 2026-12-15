-- Stripe is a payment provider OPOS has a module of (docs/specs/0032-stripe.md): its accounts
-- and the attempts paid through them pass the checks that name the providers.
ALTER TABLE "payment_attempts" DROP CONSTRAINT "payment_attempts_provider";--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" DROP CONSTRAINT "payment_provider_accounts_provider";--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_provider" CHECK ("payment_attempts"."provider" in ('fake', 'przelewy24', 'stripe'));--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" ADD CONSTRAINT "payment_provider_accounts_provider" CHECK ("payment_provider_accounts"."provider" in ('fake', 'przelewy24', 'stripe'));