ALTER TABLE "accounts" DROP CONSTRAINT "accounts_nickname_length";--> statement-breakpoint
ALTER TABLE "accounts" DROP COLUMN "nickname";--> statement-breakpoint
ALTER TABLE "accounts" DROP COLUMN "name_order";--> statement-breakpoint
DROP TYPE "public"."name_order";