import { PrayerScheduleItem, UserSettings } from '@/types';

/**
 * Pure helpers behind the Settings screen.
 *
 * Everything here is a function of its arguments with no store, no navigation
 * and no I/O, so the screen's rules can be tested directly — the same split
 * lib/home.ts uses for the Home screen.
 */

/** Prayers per day the Daily Goal picker offers. */
export const DAILY_GOAL_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Grace days a month the streak may forgive. */
export const MAX_GRACE_DAYS_OPTIONS = [1, 2, 3, 4, 5];

/**
 * Grace days that may be used back to back. Deliberately a short list: this is
 * the value that decides whether a streak survives, and the one the Home
 * screen's RhythmCard counts against, so a generous ceiling here quietly turns
 * the streak into something that never breaks.
 */
export const MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS = [1, 2, 3];

export function formatDailyGoal(times: number): string {
  return `${times} ${times === 1 ? 'time' : 'times'}`;
}

export function formatDayCount(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function formatPrayerCount(prayers: number): string {
  return `${prayers} ${prayers === 1 ? 'prayer' : 'prayers'}`;
}

/** Apple requires the numeric app id; the bundle id cannot be used in its place. */
export function appStoreListingUrl(appStoreId: string | undefined | null): string | null {
  const id = (appStoreId ?? '').trim();
  if (!/^\d+$/.test(id)) return null;

  return `https://apps.apple.com/app/id${id}`;
}

/** The listing opened straight onto the review composer. */
export function appStoreReviewUrl(appStoreId: string | undefined | null): string | null {
  const listing = appStoreListingUrl(appStoreId);
  return listing ? `${listing}?action=write-review` : null;
}

/**
 * What the Rate the App row should do, given what is actually possible.
 *
 * Three cases, decided here rather than inside the handler so the one that
 * matters can be tested: Apple's system prompt needs no app id, so an id the
 * owner has not filled in yet must not cost the user the prompt. The listing
 * link is only a fallback for where the prompt cannot be shown at all (the
 * Simulator, a build with no App Store presence), and with neither available
 * the row offers to share Sacred, because a row that only apologises is the
 * dead row this screen is meant to be rid of.
 */
export type RateAppAction =
  | { kind: 'prompt' }
  | { kind: 'listing'; url: string }
  | { kind: 'share' };

export function resolveRateAction(input: {
  promptAvailable: boolean;
  appStoreId: string | undefined | null;
}): RateAppAction {
  if (input.promptAvailable) return { kind: 'prompt' };

  const url = appStoreReviewUrl(input.appStoreId);
  return url ? { kind: 'listing', url } : { kind: 'share' };
}

export interface SharePayload {
  message: string;
  /** Left off entirely when there is no listing, rather than sharing a dead link. */
  url?: string;
}

export function buildShareMessage(listingUrl: string | null): SharePayload {
  const message =
    'Sacred pauses your most distracting apps at prayer times, so the day has room to pray in.';

  return listingUrl ? { message, url: listingUrl } : { message };
}

/**
 * The version line, or null when the manifest does not carry one.
 *
 * Null rather than a fallback string: a hardcoded "1.0.0" is exactly the stale
 * value this replaces, and inventing a number is worse than showing none.
 */
export function formatVersionLabel(version: string | undefined | null): string | null {
  const trimmed = (version ?? '').trim();
  return trimmed ? `Version ${trimmed}` : null;
}

/**
 * The schedule that notifications should actually be registered for.
 *
 * notificationsEnabled is a preference about reminders, not about the prayer
 * schedule itself: the schedule still drives app blocking and the Home screen
 * when reminders are off. Expressing the preference as "which items to
 * schedule" keeps that distinction and leaves one place to cancel from.
 */
export function notificationScheduleFor(
  settings: Pick<UserSettings, 'notificationsEnabled' | 'prayerSchedule'>
): PrayerScheduleItem[] {
  return settings.notificationsEnabled ? settings.prayerSchedule : [];
}

/** The fields user_settings actually has columns for. */
const PERSISTED_KEYS = [
  'pauseDuration',
  'dailyGoal',
  'frequency',
  'prayerStyle',
  'notificationsEnabled',
  'graceDaysEnabled',
  'maxGraceDays',
  'maxConsecutiveGraceDays',
] as const satisfies readonly (keyof UserSettings)[];

/**
 * Narrows a settings change to what user_settings can store, or null when the
 * change touches none of it.
 *
 * prayerSchedule lives in its own table and is written through
 * updatePrayerScheduleItem, so letting it reach updateUserSettings would fire a
 * pointless round trip on every schedule edit and risk rolling the schedule
 * back on an unrelated failure.
 */
export function persistableSettings(
  patch: Partial<UserSettings>
): Partial<UserSettings> | null {
  const persistable: Partial<UserSettings> = {};

  for (const key of PERSISTED_KEYS) {
    if (patch[key] !== undefined) {
      persistable[key] = patch[key] as never;
    }
  }

  return Object.keys(persistable).length > 0 ? persistable : null;
}

/**
 * Folds a stored user_settings row into the settings already in the store.
 *
 * getUserSettings does not select the prayer schedule, and a column the account
 * never set comes back null, so a plain spread would wipe the schedule and the
 * sane defaults. Only values that are actually present win.
 */
export function mergeLoadedSettings(
  current: UserSettings,
  loaded: Partial<UserSettings> | null | undefined
): UserSettings {
  if (!loaded) return current;

  const merged: UserSettings = { ...current };

  for (const key of PERSISTED_KEYS) {
    const value = loaded[key];
    if (value !== undefined && value !== null) {
      merged[key] = value as never;
    }
  }

  return withGraceDayLimits(merged);
}

/**
 * Keeps the two grace-day numbers consistent with each other.
 *
 * useAppStore.checkStreakWithGraceDays compares the consecutive count against
 * maxConsecutiveGraceDays, and the Home screen's RhythmCard draws
 * "grace day n/max". A consecutive ceiling above the monthly allowance, or a
 * zero ceiling with grace days switched on, would let the UI promise a grace
 * day the streak logic will not actually grant.
 */
export function withGraceDayLimits(settings: UserSettings): UserSettings {
  const maxConsecutive = Math.min(
    Math.max(1, settings.maxConsecutiveGraceDays),
    Math.max(1, settings.maxGraceDays)
  );

  return maxConsecutive === settings.maxConsecutiveGraceDays
    ? settings
    : { ...settings, maxConsecutiveGraceDays: maxConsecutive };
}
