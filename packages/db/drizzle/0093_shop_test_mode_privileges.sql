-- A shop's test mode (docs/specs/0023-test-a-shop-with-a-test-account.md): an org starts and ends
-- it on the edition's shop.
grant update (testing_since) on edition_shops to opos_app;
--> statement-breakpoint

-- A test order goes with what it holds when its shop's test ends (0138): the application role
-- deletes an order only while it is a test order, and a QR code only while it carries test
-- orders alone. Every other row of an order goes by its cascade.
grant delete on orders, order_qr_codes to opos_app;
--> statement-breakpoint
create policy test_orders_alone on orders as restrictive for delete to opos_app
  using (test);
--> statement-breakpoint
create policy codes_of_test_orders_alone on order_qr_codes as restrictive for delete to opos_app
  using (
    exists (
      select 1 from public.order_qr_code_orders l join public.orders o on o.id = l.order_id
      where l.qr_code_id = order_qr_codes.id and o.test
    )
    and not exists (
      select 1 from public.order_qr_code_orders l join public.orders o on o.id = l.order_id
      where l.qr_code_id = order_qr_codes.id and not o.test
    )
  );
--> statement-breakpoint

-- An edition takes its test orders with it, whoever deletes it, its tenant's deletion included;
-- a real order still keeps it, by orders_edition_fk.
create function public.delete_test_orders_of_edition() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  delete from public.orders where tenant_id = old.tenant_id and edition_id = old.id and test;
  return old;
end;
$$;
--> statement-breakpoint
create trigger editions_delete_test_orders
  before delete on editions
  for each row execute function public.delete_test_orders_of_edition();
--> statement-breakpoint
revoke execute on function public.delete_test_orders_of_edition()
  from public, anon, authenticated, service_role;
--> statement-breakpoint

-- What the fake provider keeps of an attempt (0137): a tenant table under RLS. The provider
-- writes an attempt it started and what became of it; nothing changes what was asked.
revoke all on fake_provider_attempts
  from anon, authenticated, service_role, opos_app, opos_app_global, opos_admin;
--> statement-breakpoint
grant select, insert on fake_provider_attempts to opos_app;
--> statement-breakpoint
grant update (payment, refused_at) on fake_provider_attempts to opos_app;
--> statement-breakpoint
alter table fake_provider_attempts enable row level security;
--> statement-breakpoint
alter table fake_provider_attempts force row level security;
--> statement-breakpoint
create policy tenant_isolation on fake_provider_attempts
  using (tenant_id = (select current_setting('app.tenant_id')::uuid))
  with check (tenant_id = (select current_setting('app.tenant_id')::uuid));
--> statement-breakpoint
create trigger fake_provider_attempts_set_updated_at
  before update on fake_provider_attempts
  for each row execute function public.set_updated_at();
