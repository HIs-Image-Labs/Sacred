-- ============================================================================
-- STOP SEEDING INVENTED PRAYERS INTO NEW ACCOUNTS
-- ============================================================================
--
-- 003_add_prayers_and_collections.sql taught handle_new_user to insert four
-- prayers into every new account: 'Morning Offering', 'Daily Surrender',
-- 'Evening Reflection' and 'Prayer for Peace'. Nobody wrote them, but they
-- arrive as ordinary rows in the user's own library, indistinguishable from
-- prayers they typed themselves.
--
-- The client used to carry a matching hardcoded array for signed-out users.
-- That was removed, which left this trigger as the one remaining place the app
-- puts words in a user's mouth -- and the harder one to notice, because these
-- are real rows rather than a constant in a file.
--
-- This migration redefines the function without those four inserts. Everything
-- else it does is unchanged: profile, settings, stats, the default prayer
-- schedule, and the two starter collections.
--
-- DELIBERATELY NOT DONE: no existing row is touched. An account created before
-- this migration keeps its four prayers, because by now a user may have edited
-- them, favourited them, or prayed with them, and deleting them would destroy
-- the user's own work to tidy up ours. Only accounts created from now on start
-- with an empty library.
--
-- The default prayer schedule IS kept. Four prayer times are a starting
-- configuration the user is expected to edit, not content attributed to them,
-- and updatePrayerSchedule replaces the whole set rather than appending, so
-- onboarding cannot duplicate it.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Create profile
  INSERT INTO public.profiles (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );

  -- Create default settings
  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id);

  -- Create initial stats
  INSERT INTO public.user_stats (user_id)
  VALUES (NEW.id);

  -- Create default prayer schedule
  INSERT INTO public.prayer_schedule (user_id, name, time, duration, enabled, sort_order)
  VALUES
    (NEW.id, 'Morning Prayer', '07:00', 5, true, 1),
    (NEW.id, 'Noon Prayer', '12:00', 5, true, 2),
    (NEW.id, 'Evening Prayer', '18:00', 5, true, 3),
    (NEW.id, 'Night Prayer', '21:00', 5, true, 4);

  -- Create default prayer collections.
  -- These are empty folders, not authored content, so they stay. The ids are
  -- no longer captured because nothing is inserted into them any more.
  INSERT INTO public.prayer_collections (user_id, name, description, color, sort_order)
  VALUES
    (NEW.id, 'Morning', 'Prayers to start the day', 'amber', 1),
    (NEW.id, 'Evening', 'Prayers for reflection and rest', 'purple', 2);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
