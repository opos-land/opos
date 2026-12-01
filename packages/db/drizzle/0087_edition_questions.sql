CREATE TABLE "edition_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"position" integer NOT NULL,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edition_questions_question" CHECK (char_length(btrim("edition_questions"."question")) between 1 and 200),
	CONSTRAINT "edition_questions_answer" CHECK ("edition_questions"."answer" ~ '\S' and char_length("edition_questions"."answer") <= 2000),
	CONSTRAINT "edition_questions_position" CHECK ("edition_questions"."position" >= 1)
);
--> statement-breakpoint
ALTER TABLE "edition_questions" ADD CONSTRAINT "edition_questions_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "edition_questions_tenant_edition_position_idx" ON "edition_questions" USING btree ("tenant_id","edition_id","position");