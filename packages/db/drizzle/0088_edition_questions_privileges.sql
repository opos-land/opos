-- An edition's questions (docs/specs/0019-edition-faq.md): a tenant table under RLS, an edition's.
revoke all on edition_questions
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint

-- A question: its wording, its answer, its place and whether it is hidden change; it never moves
-- to another edition.
grant select, insert, delete on edition_questions to opos_app;
--> statement-breakpoint
grant update (question, answer, position, hidden_at) on edition_questions to opos_app;
--> statement-breakpoint
alter table edition_questions enable row level security;
--> statement-breakpoint
alter table edition_questions force row level security;
--> statement-breakpoint
create policy tenant_isolation on edition_questions
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger edition_questions_set_updated_at
  before update on edition_questions
  for each row execute function public.set_updated_at();
