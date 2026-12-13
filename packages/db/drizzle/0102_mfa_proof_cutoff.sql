ALTER TABLE "accounts" ADD COLUMN "mfa_proof_cutoff" timestamp with time zone;--> statement-breakpoint
-- For accounts enrolled at rollout, a proof needs to be newer than their current enrollment.
-- Accounts without a factor may still have old access tokens, so start them at the rollout time.
update public.accounts
  set mfa_proof_cutoff = coalesce(mfa_enabled_at, statement_timestamp());
--> statement-breakpoint

-- Keep the cutoff when a factor is reenabled. This trigger runs in the factor transaction,
-- including admin resets, and keeps the account lock and mirror semantics of the prior function.
create or replace function public.opos_handle_mfa_factor_change() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := case tg_op when 'DELETE' then old.user_id else new.user_id end;
  verified boolean;
begin
  perform 1 from public.accounts where id = account_id for no key update;
  select exists (
    select 1 from auth.mfa_factors where user_id = account_id and status = 'verified'
  ) into verified;
  update public.accounts
    set mfa_enabled_at = case when verified then now() end,
        mfa_proof_cutoff = case when verified then mfa_proof_cutoff
          else greatest(mfa_proof_cutoff, clock_timestamp()) end
    where id = account_id and (mfa_enabled_at is not null) is distinct from verified;
  return null;
end;
$$;
--> statement-breakpoint
revoke execute on function public.opos_handle_mfa_factor_change() from public;
