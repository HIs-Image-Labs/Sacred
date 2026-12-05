-- Durable, per-account record of whether a user finished onboarding.
--
-- Before this, onboarding completion lived only in the in-memory zustand store
-- (useAppStore.isOnboarded), which starts false on every launch. That left no
-- way to tell a brand new user from a returning one, so the app could not
-- safely route anyone into the onboarding screens: doing so would have
-- re-onboarded existing users on every cold start. Instead sign-in and sign-up
-- both jumped straight to /(tabs), which made the value/apps/frequency screens
-- unreachable and meant onboarding never ran for anybody.
--
-- No backfill: onboarding has never actually run for any account, so false is
-- the truthful starting value for every existing row. Each account walks the
-- flow once, then this flips to true for good.
ALTER TABLE public.profiles
ADD COLUMN onboarding_completed BOOLEAN NOT NULL DEFAULT false;
