CREATE TYPE "public"."notice_kind" AS ENUM('info', 'warning', 'caution');--> statement-breakpoint
ALTER TABLE "ticket_types" ADD COLUMN "notice" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_types" ADD COLUMN "notice_kind" "notice_kind" DEFAULT 'info' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_types" ADD CONSTRAINT "ticket_types_notice" CHECK (char_length("ticket_types"."notice") <= 500);