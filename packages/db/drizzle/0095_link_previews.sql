-- The previews of shared links (docs/specs/0024-link-previews.md): the pictures of the
-- convention's page, an edition's page and its shop, and the description of each.
CREATE TABLE "edition_link_preview_images" (
	"tenant_id" uuid NOT NULL,
	"edition_id" uuid NOT NULL,
	"page" text NOT NULL,
	"file_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edition_link_preview_images_pkey" PRIMARY KEY("edition_id","page"),
	CONSTRAINT "edition_link_preview_images_file_unique" UNIQUE("file_id"),
	CONSTRAINT "edition_link_preview_images_page" CHECK ("edition_link_preview_images"."page" in ('edition', 'shop'))
);
--> statement-breakpoint
CREATE TABLE "tenant_link_preview_images" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"file_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edition_shops" ADD COLUMN "link_preview_description" text;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "link_preview_description" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "link_preview_description" text;--> statement-breakpoint
ALTER TABLE "edition_link_preview_images" ADD CONSTRAINT "edition_link_preview_images_edition_fk" FOREIGN KEY ("edition_id","tenant_id") REFERENCES "public"."editions"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition_link_preview_images" ADD CONSTRAINT "edition_link_preview_images_file_fk" FOREIGN KEY ("file_id","tenant_id","edition_id") REFERENCES "public"."uploaded_files"("id","tenant_id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_link_preview_images" ADD CONSTRAINT "tenant_link_preview_images_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_link_preview_images" ADD CONSTRAINT "tenant_link_preview_images_file_fk" FOREIGN KEY ("file_id","tenant_id") REFERENCES "public"."uploaded_files"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "edition_link_preview_images_tenant_edition_idx" ON "edition_link_preview_images" USING btree ("tenant_id","edition_id");--> statement-breakpoint
ALTER TABLE "edition_shops" ADD CONSTRAINT "edition_shops_link_preview_description" CHECK ("edition_shops"."link_preview_description" ~ '\S' and "edition_shops"."link_preview_description" !~ '[\n\r]' and char_length("edition_shops"."link_preview_description") <= 200);--> statement-breakpoint
ALTER TABLE "editions" ADD CONSTRAINT "editions_link_preview_description" CHECK ("editions"."link_preview_description" ~ '\S' and "editions"."link_preview_description" !~ '[\n\r]' and char_length("editions"."link_preview_description") <= 200);--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_link_preview_description" CHECK ("tenants"."link_preview_description" ~ '\S' and "tenants"."link_preview_description" !~ '[\n\r]' and char_length("tenants"."link_preview_description") <= 200);