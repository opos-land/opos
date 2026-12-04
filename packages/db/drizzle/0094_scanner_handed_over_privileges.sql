-- A new pairing code makes the scanner the org's who gave it (docs/specs/0007-scanner.md, D14;
-- 0146): the application role points it at that org's membership, which
-- scanner_devices_enabled_by_fk keeps within the scanner's tenant. Its name, its end and its
-- edition stay beyond the role.
grant update (enabled_by_membership_id) on scanner_devices to opos_app;
--> statement-breakpoint

-- The org changes only with a new pairing code, which takes the scanner from the phone that held
-- it, so that no phone keeps the scanner through the change. A scanner whose org left the team
-- stays stopped for good: it is handed to no org again. The foreign key empties the org when it
-- leaves, which stays allowed.
create function public.ensure_scanner_handed_over_with_a_new_code() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.enabled_by_membership_id is null
    or new.enabled_by_membership_id is not distinct from old.enabled_by_membership_id then
    return new;
  end if;
  if old.enabled_by_membership_id is null
    or new.token_hash is not null
    or new.paired_at is not null
    or new.pairing_code_hash is not distinct from old.pairing_code_hash then
    raise exception 'a scanner is handed to another org only with a new pairing code, and never once its org has left'
      using errcode = 'check_violation', constraint = 'scanner_devices_handed_over_with_a_new_code';
  end if;
  return new;
end;
$$;
--> statement-breakpoint
create trigger scanner_devices_handed_over_with_a_new_code
  before update of enabled_by_membership_id on scanner_devices
  for each row execute function public.ensure_scanner_handed_over_with_a_new_code();
--> statement-breakpoint
revoke execute on function public.ensure_scanner_handed_over_with_a_new_code()
  from public, anon, authenticated, service_role;
