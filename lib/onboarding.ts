import { PrayerScheduleItem } from '@/types';

/**
 * Pure helpers behind the onboarding frequency step.
 *
 * The step asks the one question that should shape the whole app — how often
 * the user wants to pause — so its answer has to become a real schedule.
 * Everything here is a function of (frequency, existing schedule) with no
 * store, no navigation and no I/O, so the screen's logic can be tested
 * directly. Writing the result to the account is the screen's job.
 */

/** A schedule entry before the database assigns it a real id. */
type ScheduleTemplate = Pick<PrayerScheduleItem, 'name' | 'time' | 'duration'> & {
  /** Stable, human-readable id fragment, so generated ids never collide. */
  slug: string;
};

/**
 * The rhythm each answer buys, in the user's own terms.
 *
 * Two things vary together on purpose. The count rises with the frequency,
 * and the length of each pause falls: someone who wants a single daily moment
 * wants it to be worth stopping for, while someone who wants to be
 * interrupted all day cannot afford ten minutes each time. Keeping both in
 * one table means the three options are visibly different from each other —
 * which is the whole point of asking.
 *
 * Times sit inside waking hours and away from the hour boundaries that
 * calendars pile meetings onto, and they are listed in clock order because
 * both Home's day plan and the iOS shield registration read them in order.
 */
const TEMPLATES: Record<'once' | 'few' | 'every', ScheduleTemplate[]> = {
  once: [{ slug: 'morning', name: 'Morning Prayer', time: '07:00', duration: 10 }],
  few: [
    { slug: 'morning', name: 'Morning Prayer', time: '07:00', duration: 5 },
    { slug: 'midday', name: 'Midday Pause', time: '12:30', duration: 5 },
    { slug: 'evening', name: 'Evening Prayer', time: '21:00', duration: 5 },
  ],
  every: [
    { slug: 'morning', name: 'Morning Prayer', time: '07:00', duration: 3 },
    { slug: 'mid-morning', name: 'Mid-Morning Pause', time: '10:00', duration: 3 },
    { slug: 'midday', name: 'Midday Pause', time: '13:00', duration: 3 },
    { slug: 'afternoon', name: 'Afternoon Pause', time: '16:00', duration: 3 },
    { slug: 'evening', name: 'Evening Prayer', time: '19:00', duration: 3 },
    { slug: 'night', name: 'Night Prayer', time: '21:30', duration: 3 },
  ],
};

/**
 * The option to use when the stored answer is not one we recognise.
 *
 * settings.frequency round-trips through the server as free-form text, so a
 * stale or hand-edited row must still produce a usable schedule rather than
 * an empty one — an empty schedule blocks nothing and prompts nothing.
 */
const FALLBACK_FREQUENCY = 'few';

export interface BuildScheduleOptions {
  /** Prefix for the generated ids. Defaults to 'onboarding'. */
  idPrefix?: string;
}

/**
 * The prayer times an account should start with, given the rhythm it chose.
 *
 * The ids here are placeholders: `createPrayerScheduleItem` ignores them and
 * the database issues the real ones. They exist so the result can be rendered
 * or diffed before it is saved, and they are distinct so a keyed list cannot
 * collapse two entries into one.
 */
export function buildScheduleForFrequency(
  frequency: 'once' | 'few' | 'every',
  options: BuildScheduleOptions = {}
): PrayerScheduleItem[] {
  const { idPrefix = 'onboarding' } = options;
  const templates = TEMPLATES[frequency] ?? TEMPLATES[FALLBACK_FREQUENCY];

  // Mapped into new objects every call: callers hand these straight to the
  // database and into the store, and a shared array would let one account's
  // edits leak into the next.
  return templates.map(({ slug, name, time, duration }) => ({
    id: `${idPrefix}-${slug}`,
    name,
    time,
    duration,
    enabled: true,
  }));
}

/**
 * Whether onboarding may write a generated schedule for this account.
 *
 * Seed-only, never replace. Onboarding is not a one-time event in practice:
 * `hydrateOnboarding` deliberately falls back to "not onboarded" whenever the
 * completion flag cannot be read, so a returning user with hand-edited prayer
 * times can land back on this step after nothing worse than a dropped
 * connection. Replacing their schedule there would destroy real setup to
 * honour a question they answered months ago, so an account that already has
 * any prayer time — switched off counts, since switching one off is a
 * deliberate choice — keeps it.
 *
 * A schedule that could not be read is treated as "leave it alone" for the
 * same reason: a failed fetch must never be mistaken for an empty slate.
 */
export function shouldSeedSchedule(
  existing: PrayerScheduleItem[] | null | undefined
): boolean {
  return Array.isArray(existing) && existing.length === 0;
}
