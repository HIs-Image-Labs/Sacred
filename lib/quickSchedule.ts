import { PrayerScheduleItem } from '@/types';
import { formatClock, parseScheduleTime } from '@/lib/home';

/**
 * Pure rules behind the Home screen's quick "add a prayer time" sheet.
 *
 * Split out for the same reason lib/home.ts is: a function of (draft,
 * schedule) with no store, no navigation and no I/O can be tested directly,
 * which is what the sheet this replaces never was — its save handler quietly
 * dropped anything that was not a daily prayer, and nothing could catch it.
 */

/**
 * Lengths the quick sheet offers, matching the prayer-schedule modal's own
 * durationOptions. Kept identical on purpose: two screens offering different
 * sets of minutes for the same field would make the schedule look arbitrary.
 */
export const QUICK_SCHEDULE_DURATIONS = [2, 5, 10, 15, 20, 30, 45, 60] as const;

/** What the prayer-schedule modal gives a brand-new prayer. */
export const DEFAULT_QUICK_SCHEDULE_DURATION = 5;

/** One-tap names, so the common case needs no typing. */
export const QUICK_PRAYER_NAMES = [
  'Morning Prayer',
  'Midday Prayer',
  'Evening Prayer',
  'Night Prayer',
] as const;

export interface QuickScheduleDraft {
  name: string;
  /** "HH:mm", 24-hour — the format PrayerScheduleItem.time stores. */
  time: string;
  /** Minutes. */
  duration: number;
}

export type QuickScheduleResult =
  | { ok: true; item: PrayerScheduleItem }
  | { ok: false; error: string };

/** A picked wall-clock time as the "HH:mm" string the schedule stores. */
export function toScheduleTime(date: Date): string {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');

  return `${hours}:${minutes}`;
}

/** How coarse the sheet's opening time is. */
const QUARTER_HOUR_MINUTES = 15;

/**
 * The time the sheet should open on: now, rounded up to the next quarter hour.
 *
 * A picker that opens on the current minute invites a prayer time that is
 * already in the past, which would read as missed the moment it is saved.
 * Rounding up keeps the first offer something the user can still keep today.
 */
export function nextQuarterHour(now: Date): Date {
  const rounded = new Date(now);
  rounded.setSeconds(0, 0);

  const remainder = rounded.getMinutes() % QUARTER_HOUR_MINUTES;
  // Already exactly on a quarter: leave it, rather than skipping a usable slot.
  if (remainder !== 0 || now.getSeconds() > 0 || now.getMilliseconds() > 0) {
    rounded.setMinutes(rounded.getMinutes() + (QUARTER_HOUR_MINUTES - remainder));
  }

  return rounded;
}

/**
 * Counts every id handed out this session.
 *
 * Needed because two prayers can be added inside the same millisecond, which
 * would otherwise produce the same timestamp-derived id.
 */
let idCounter = 0;

/**
 * An id for a new prayer time that nothing in the schedule already holds.
 *
 * Deliberately not derived from the schedule's length: that was the old bug —
 * ids 1, 2, 3 with the middle one deleted left a length of 2, so the next
 * prayer was handed '3', which another prayer still answered to. Editing or
 * deleting either then hit the wrong row. A timestamp plus a session counter
 * cannot repeat, and the loop makes that true even against ids that came from
 * somewhere else entirely, such as Supabase row uuids.
 */
export function makeScheduleItemId(existing: PrayerScheduleItem[]): string {
  const taken = new Set(existing.map((entry) => entry.id));

  for (;;) {
    const candidate = `quick-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * The length to pre-select, read off the schedule the user already keeps.
 *
 * Someone who prays for 20 minutes everywhere else means 20 minutes here too,
 * so the sheet starts from their own habit rather than a house default. Only
 * lengths the picker can actually show count, and the smallest wins a tie, so
 * the pre-selection is the same every time the sheet opens.
 */
export function defaultQuickScheduleDuration(existing: PrayerScheduleItem[]): number {
  const counts = new Map<number, number>();

  for (const entry of existing) {
    if (!QUICK_SCHEDULE_DURATIONS.includes(entry.duration as never)) continue;
    counts.set(entry.duration, (counts.get(entry.duration) ?? 0) + 1);
  }

  let best: number | null = null;
  let bestCount = 0;

  for (const [duration, count] of counts) {
    if (count > bestCount || (count === bestCount && best !== null && duration < best)) {
      best = duration;
      bestCount = count;
    }
  }

  return best ?? DEFAULT_QUICK_SCHEDULE_DURATION;
}

/**
 * Turns a draft into a prayer the schedule can hold, or says why it cannot.
 *
 * Every rejection carries a sentence the sheet can show. The sheet it replaces
 * had a save handler that ran only for daily prayers and had no else branch at
 * all, so a "Once" prayer vanished with no message; nothing offered here may
 * fail that quietly.
 *
 * There is no repeat option, and that is a limit of the data model rather than
 * a choice: PrayerScheduleItem is (name, time, duration, enabled) with no date
 * and no recurrence, so a one-off prayer cannot be stored, and the blocking
 * schedule treats every item as every day. Offering "Once" would mean offering
 * a control the app has nowhere to put.
 */
export function buildQuickScheduleItem(
  draft: QuickScheduleDraft,
  existing: PrayerScheduleItem[]
): QuickScheduleResult {
  const name = draft.name.trim();
  if (!name) {
    return { ok: false, error: 'Give this prayer time a name.' };
  }

  const minutes = parseScheduleTime(draft.time);
  if (minutes === null) {
    return { ok: false, error: 'Choose a time for this prayer.' };
  }

  if (!Number.isFinite(draft.duration) || draft.duration <= 0) {
    return { ok: false, error: 'Choose how long this prayer should last.' };
  }

  // A prayer the user switched off still owns its slot in the schedule and
  // still shows in the modal, so a clash with it is a real clash: silently
  // adding a second prayer at the same minute would leave two rows the user
  // cannot tell apart, and two reminders firing together.
  const clash = existing.find((entry) => parseScheduleTime(entry.time) === minutes);
  if (clash) {
    return {
      ok: false,
      error: `${clash.name} is already set for ${formatClock(minutes)}.`,
    };
  }

  return {
    ok: true,
    item: {
      id: makeScheduleItemId(existing),
      name,
      time: draft.time,
      duration: Math.round(draft.duration),
      enabled: true,
    },
  };
}

export function appendScheduleItem(
  existing: PrayerScheduleItem[],
  item: PrayerScheduleItem
): PrayerScheduleItem[] {
  return [...existing, item];
}

/**
 * Swaps the locally built prayer for the row Supabase stored.
 *
 * The sheet shows the new prayer time before the write finishes, so for a
 * moment the store holds an id Supabase has never heard of. Putting the real
 * row id in its place is what keeps a later edit or delete pointed at the
 * right row.
 */
export function replaceScheduleItem(
  existing: PrayerScheduleItem[],
  id: string,
  replacement: PrayerScheduleItem
): PrayerScheduleItem[] {
  return existing.map((entry) => (entry.id === id ? replacement : entry));
}

export function removeScheduleItem(
  existing: PrayerScheduleItem[],
  id: string
): PrayerScheduleItem[] {
  return existing.filter((entry) => entry.id !== id);
}
