import { PrayerScheduleItem, PrayerSession } from '@/types';
import { ScheduledPrayer, buildDayPlan, getFocus } from '@/lib/home';

/**
 * Pure helpers behind the prayer session flow.
 *
 * Same shape as lib/home.ts: functions of their arguments only, no store, no
 * navigation and no I/O, so the screens' logic can be tested directly.
 *
 * # Duration units
 *
 * A prayer's length is held in SECONDS everywhere in the app — in
 * `PrayerSession.duration`, in the store, and in every screen. Seconds are the
 * unit the user actually earns: the shortest prayer that counts is 30 seconds,
 * so flooring to whole minutes before saving threw real prayers away.
 *
 * The `prayer_sessions.duration` column and the `update_stats_after_prayer`
 * RPC's `p_duration` are MINUTES (the RPC adds it straight onto
 * `user_stats.total_minutes`). lib/database.ts is the one boundary that
 * converts, using the two functions below — nothing else in the app should.
 */

/** Length a scheduled prayer falls back to when the schedule gives none. */
export const DEFAULT_PRAYER_MINUTES = 5;

/** The shortest prayer that counts as one, in seconds. */
export const MINIMUM_PRAYER_SECONDS = 30;

/** How much time "Extend prayer" adds, in seconds. */
export const EXTEND_BY_SECONDS = 5 * 60;

/**
 * Seconds of prayer as the whole minutes the database column holds.
 *
 * Rounds to the nearest minute but never down to zero: a 50-second prayer is a
 * prayer, and `Math.floor` turned it into a row claiming the user prayed for no
 * time at all. Rounding up the first minute costs at most a minute of reported
 * total time; flooring cost the user the whole session.
 */
export function secondsToStoredMinutes(seconds: number | null | undefined): number {
  const safe = Math.max(0, Math.floor(seconds ?? 0));
  if (safe === 0) return 0;

  return Math.max(1, Math.round(safe / 60));
}

/** Whole minutes read back out of the database as seconds. */
export function storedMinutesToSeconds(minutes: number | null | undefined): number {
  return Math.max(0, Math.round(minutes ?? 0)) * 60;
}

/** "4:23" — a running prayer timer. */
export function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;

  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * How long a finished prayer lasted, in words, or null when it is not known.
 *
 * Null rather than a guess: the celebration screen used to claim "2 minutes
 * with God" whenever it could not find the session, which is a number the app
 * invented about the user's prayer life.
 */
export function formatDurationPhrase(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null;

  const safe = Math.max(0, Math.floor(seconds));
  if (safe < 60) return 'Less than a minute';

  const minutes = Math.floor(safe / 60);
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/**
 * Fraction of the prayer's intended length that has passed, 0 to 1.
 *
 * Takes the target so the progress indicator tracks the prayer the user
 * actually scheduled; it used to divide by a hardcoded two minutes, so a five
 * minute prayer looked finished at 40% of the way through.
 */
export function getSessionProgress(elapsedSeconds: number, targetSeconds: number): number {
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0) return 1;

  return Math.min(Math.max(elapsedSeconds / targetSeconds, 0), 1);
}

/**
 * The new target after the user asks for more time.
 *
 * Measured from whichever is later, the old target or now, so extending a
 * prayer that has already run past its target still buys real time rather than
 * landing in the past.
 */
export function extendTarget(
  targetSeconds: number,
  elapsedSeconds: number,
  bySeconds: number = EXTEND_BY_SECONDS
): number {
  return Math.max(targetSeconds, elapsedSeconds) + bySeconds;
}

/**
 * The scheduled prayer the user is about to pray, or null when none is open.
 *
 * Deliberately routed through the Home screen's own buildDayPlan/getFocus so
 * the pause length offered here can never disagree with the length Home's focus
 * card advertises for the same prayer. `currentPrayer` is null because this
 * answers "what is the user about to start", not "what is running".
 */
export function getPendingScheduledPrayer(
  schedule: PrayerScheduleItem[],
  sessions: PrayerSession[],
  now: Date
): ScheduledPrayer | null {
  const focus = getFocus(buildDayPlan(schedule, sessions, now), now, null);

  if (focus.kind === 'missed' || focus.kind === 'upcoming') return focus.prayer;
  return null;
}

/** A scheduled prayer's length in minutes, falling back to the default. */
export function getScheduledDurationMinutes(prayer: ScheduledPrayer | null | undefined): number {
  const duration = prayer?.item.duration;

  return typeof duration === 'number' && duration > 0 ? duration : DEFAULT_PRAYER_MINUTES;
}

/**
 * A Sunday-first week array from the database as the Monday-first week the
 * charts draw. Anything that is not a full week reads as an empty one.
 */
export function toMondayFirstWeek(week: number[] | null | undefined): number[] {
  if (!Array.isArray(week) || week.length !== 7) return [0, 0, 0, 0, 0, 0, 0];

  return [...week.slice(1), week[0]];
}

/**
 * The prayer record for a session the native Android overlay completed.
 *
 * The overlay reports only which scheduled prayer finished, so its length
 * comes from the schedule. Built here so the duration is converted to seconds
 * in one place rather than at the listener, where it was being saved as
 * minutes into a column the rest of the app reads as seconds.
 */
export function buildNativePrayerRecord(
  schedule: PrayerScheduleItem[],
  scheduleId: string,
  completedAt: Date
): Omit<PrayerSession, 'id'> {
  const item = schedule.find((entry) => entry.id === scheduleId);
  const minutes = typeof item?.duration === 'number' && item.duration > 0
    ? item.duration
    : DEFAULT_PRAYER_MINUTES;
  const durationSeconds = minutes * 60;

  return {
    startedAt: new Date(completedAt.getTime() - durationSeconds * 1000),
    completedAt,
    duration: durationSeconds,
    triggeredBy: scheduleId,
    completed: true,
    mode: 'silent',
    tags: [],
  };
}
