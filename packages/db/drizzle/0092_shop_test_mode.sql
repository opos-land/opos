CREATE TABLE "fake_provider_attempts" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"account" text NOT NULL,
	"request" jsonb NOT NULL,
	"payment" jsonb,
	"refused_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- A test account beside the real one: every account so far is the real one, and the key
-- becomes the tenant and the mode (docs/specs/0023-test-a-shop-with-a-test-account.md, T1).
ALTER TABLE "payment_provider_accounts" ADD COLUMN "mode" text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" DROP CONSTRAINT "payment_provider_accounts_pkey";--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" ADD CONSTRAINT "payment_provider_accounts_pkey" PRIMARY KEY("tenant_id","mode");--> statement-breakpoint
ALTER TABLE "edition_shops" ADD COLUMN "testing_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_id_tenant_edition_unique" UNIQUE("id","tenant_id","edition_id");--> statement-breakpoint
ALTER TABLE "fake_provider_attempts" ADD CONSTRAINT "fake_provider_attempts_attempt_fk" FOREIGN KEY ("attempt_id","tenant_id","edition_id") REFERENCES "public"."payment_attempts"("id","tenant_id","edition_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fake_provider_attempts_tenant_idx" ON "fake_provider_attempts" USING btree ("tenant_id");--> statement-breakpoint
ALTER TABLE "edition_shops" ADD CONSTRAINT "edition_shops_one_state" CHECK ("edition_shops"."opened_at" is null or "edition_shops"."testing_since" is null);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_test_in_shop" CHECK (not "orders"."test" or ("orders"."manual_reason" is null and "orders"."email" is not null));--> statement-breakpoint
ALTER TABLE "payment_provider_accounts" ADD CONSTRAINT "payment_provider_accounts_mode" CHECK ("payment_provider_accounts"."mode" in ('live', 'test'));