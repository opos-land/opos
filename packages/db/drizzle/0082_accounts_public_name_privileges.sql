-- The public name is one text the account types; the first and the last name are for the
-- conventions and the admins alone (docs/specs/0017-public-name.md). accounts has no RLS, so the
-- column grants are the limit (docs/ARCHITECTURE.md, Tenant isolation).

-- PATCH /me changes the public name.
grant update (public_name) on accounts to opos_app;--> statement-breakpoint

-- The public routes read the public name, and no longer the first or the last name.
revoke select (first_name, last_name) on accounts from opos_app_global;--> statement-breakpoint
grant select (public_name) on accounts to opos_app_global;--> statement-breakpoint

-- An admin clears the public name alone; the first and the last name are never public.
grant select (public_name) on accounts to opos_admin;--> statement-breakpoint
revoke update (first_name, last_name) on accounts from opos_admin;--> statement-breakpoint
grant update (public_name) on accounts to opos_admin;--> statement-breakpoint

-- A name that comes with a new user reaches accounts through this mirror alone, where the API
-- refuses nothing, so it takes out the control characters and the characters that turn the
-- direction of the text (docs/specs/0017-public-name.md, U1). The public name comes from the
-- sign-up form alone; a name from Google fills the first and the last name, never the public one.
create or replace function public.handle_auth_user_created() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  hidden constant text := '[\u0001-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]';
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  full_name text := nullif(trim(regexp_replace(meta ->> 'full_name', hidden, '', 'g')), '');
  space_at int := coalesce(position(' ' in full_name), 0);
begin
  insert into public.accounts (id, email, email_confirmed_at, first_name, last_name, public_name, locale)
  values (
    new.id,
    lower(new.email),
    new.email_confirmed_at,
    coalesce(
      nullif(trim(regexp_replace(meta ->> 'first_name', hidden, '', 'g')), ''),
      case when space_at > 0 then left(full_name, space_at - 1) else full_name end
    ),
    coalesce(
      nullif(trim(regexp_replace(meta ->> 'last_name', hidden, '', 'g')), ''),
      case when space_at > 0 then nullif(trim(substr(full_name, space_at + 1)), '') end
    ),
    left(nullif(trim(regexp_replace(meta ->> 'public_name', hidden, '', 'g')), ''), 50),
    nullif(trim(meta ->> 'locale'), '')
  );
  return new;
end;
$$;
