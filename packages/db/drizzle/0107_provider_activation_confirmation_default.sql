-- A compatibility measure for the release before the confirmation of activation: it may still
-- write accounts while the new one is rolled out or after a rollback, and its inserts name no such
-- column. An account it writes counts as confirmed, as it did. The API names the column on every
-- insert it makes, null for an account awaiting its confirmation. A follow-up drops the default
-- once that release is gone.
ALTER TABLE "payment_provider_accounts" ALTER COLUMN "activation_confirmed_at" SET DEFAULT now();
