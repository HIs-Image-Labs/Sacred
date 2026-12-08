import { PrayerSession } from '@/types';
import { mondayFirstIndex } from '@/lib/home';

/**
 * Pure helpers behind the Journey screen.
 *
 * Home owns today; Journey owns history, so everything here is a function of
 * (sessions, totals, today) with no store, no navigation and no I/O.
 */

/**
 * A running total of time spent in prayer, as a person would say it.
 *
 * Totals under an hour are the common case for a new account, and "0h 23m"
 * reads like a stopwatch rather than an answer, so the hour is only mentioned
 * once there is one.
 */
export function formatTotalTime(minutes: number): string {
  // Stats arrive from the server and from summed session durations, so a
  // missing or negative total is possible; it must not surface as "NaNm".
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;

  const hours = Math.floor(safe / 60);
  const mins = safe % 60;

  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;

  return `${hours}h ${mins}m`;
}

/** How many weeks of history the heat map covers by default. */
export const HEAT_MAP_WEEKS = 12;

/** The top intensity step a day can reach. */
export const MAX_HEAT_LEVEL = 4;

/**
 * Whether a session counts as a prayer that happened.
 *
 * A pause that was started and abandoned is not a prayer, and the server only
 * counts completed ones towards totals, so history has to agree with that or
 * the heat map and the totals beside it would disagree.
 */
export function isCompletedPrayer(session: PrayerSession): boolean {
  return Boolean(session?.completed);
}

/** 'YYYY-MM-DD' for a date in the device's own time zone. */
export function localDayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The intensity step for a day's prayer count.
 *
 * Zero always maps to zero: a day with no prayers must be drawn as empty, or
 * the chart claims activity that never happened. The scale is absolute rather
 * than relative to the busiest day, because prayers per day are single digits
 * by nature — scaling to the maximum would paint a single prayer during a
 * quiet stretch the same shade as a five-prayer day.
 */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(count) || count <= 0) return 0;

  return Math.min(Math.floor(count), MAX_HEAT_LEVEL) as 1 | 2 | 3 | 4;
}

/**
 * Local midnight on the first day the heat map shows.
 *
 * The screen asks the database for history from this instant, so the query
 * window and the grid cannot drift apart: both are derived from the same
 * Monday, found with the Home screen's own week indexing.
 */
export function historyWindowStart(today: Date, weeks: number = HEAT_MAP_WEEKS): Date {
  const weekCount = Math.max(1, Math.floor(weeks));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - mondayFirstIndex(start) - (weekCount - 1) * 7);

  return start;
}

export interface HeatDay {
  /** Local midnight of the day this cell stands for. */
  date: Date;
  /** Stable key, 'YYYY-MM-DD' in local time. */
  key: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  /** A day later than today — it has not happened, so it is not a zero. */
  future: boolean;
}

export interface HeatCalendar {
  /** Oldest week first; each entry is a Monday-first run of exactly 7 days. */
  weeks: HeatDay[][];
  weekCount: number;
  /** Days in the window that have already happened. */
  elapsedDays: number;
  /** Elapsed days with at least one prayer. */
  activeDays: number;
  totalPrayers: number;
  busiestCount: number;
  /** One label per month boundary, for the column axis. */
  monthLabels: { weekIndex: number; label: string }[];
}

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * A contribution-graph grid of the last `weeks` weeks of prayer.
 *
 * Weeks run Monday-first — the same week shape the Home screen's dot row uses,
 * via mondayFirstIndex — and the window always ends with the week containing
 * `today`, so the newest column is the current week rather than a partial one
 * hanging off the end.
 */
export function buildHeatCalendar(
  sessions: PrayerSession[],
  today: Date,
  weeks: number = HEAT_MAP_WEEKS
): HeatCalendar {
  const weekCount = Math.max(1, Math.floor(weeks));

  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = localDayKey(todayMidnight);

  const start = historyWindowStart(todayMidnight, weekCount);

  const counts = new Map<string, number>();
  for (const session of sessions) {
    if (!isCompletedPrayer(session)) continue;
    const key = localDayKey(session.startedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const calendarWeeks: HeatDay[][] = [];
  let elapsedDays = 0;
  let activeDays = 0;
  let totalPrayers = 0;
  let busiestCount = 0;

  for (let week = 0; week < weekCount; week += 1) {
    const days: HeatDay[] = [];

    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(start);
      date.setDate(date.getDate() + week * 7 + weekday);

      const key = localDayKey(date);
      const future = date.getTime() > todayMidnight.getTime();
      // A day yet to come holds no count — not even a zero one, since the user
      // has not had the chance to pray it.
      const count = future ? 0 : counts.get(key) ?? 0;

      if (!future) {
        elapsedDays += 1;
        totalPrayers += count;
        if (count > 0) activeDays += 1;
        busiestCount = Math.max(busiestCount, count);
      }

      days.push({
        date,
        key,
        count,
        level: heatLevel(count),
        isToday: key === todayKey,
        future,
      });
    }

    calendarWeeks.push(days);
  }

  const monthLabels: { weekIndex: number; label: string }[] = [];
  calendarWeeks.forEach((week, weekIndex) => {
    const month = week[0].date.getMonth();
    const previous = monthLabels[monthLabels.length - 1];
    if (!previous || previous.label !== MONTH_LABELS[month]) {
      monthLabels.push({ weekIndex, label: MONTH_LABELS[month] });
    }
  });

  return {
    weeks: calendarWeeks,
    weekCount,
    elapsedDays,
    activeDays,
    totalPrayers,
    busiestCount,
    monthLabels,
  };
}

/** What the heat map says, for a reader who cannot see the grid. */
export function describeHeatCalendar(calendar: HeatCalendar): string {
  const opening = `Prayer history for the last ${calendar.weekCount} weeks.`;

  if (calendar.totalPrayers === 0) {
    return `${opening} No prayers recorded yet.`;
  }

  return (
    `${opening} Prayed on ${calendar.activeDays} of ${calendar.elapsedDays} days, ` +
    `${calendar.totalPrayers} prayer${calendar.totalPrayers === 1 ? '' : 's'} in all. ` +
    `Busiest day: ${calendar.busiestCount} prayer${calendar.busiestCount === 1 ? '' : 's'}.`
  );
}

export type TimeOfDayKey = 'early' | 'morning' | 'afternoon' | 'evening' | 'night';

export interface TimeOfDayBucket {
  key: TimeOfDayKey;
  label: string;
  /** Plain-language span, for the row's second line. */
  range: string;
  count: number;
  /** Share of all counted prayers, 0 to 1. Zero when there is no history. */
  share: number;
}

export interface TimeOfDayBreakdown {
  /** Always all five buckets, in the order the day runs. */
  buckets: TimeOfDayBucket[];
  total: number;
  /** The busiest part of the day, or null when nothing has been prayed. */
  peak: TimeOfDayBucket | null;
}

/**
 * The parts of the day, in the order a day runs.
 *
 * `from` is inclusive and `to` exclusive, both in local hours. Night is the
 * only span that wraps past midnight, so it is matched by exclusion rather
 * than by a range.
 */
const TIME_OF_DAY: { key: TimeOfDayKey; label: string; range: string; from: number; to: number }[] = [
  { key: 'early', label: 'Early morning', range: '4am – 8am', from: 4, to: 8 },
  { key: 'morning', label: 'Morning', range: '8am – noon', from: 8, to: 12 },
  { key: 'afternoon', label: 'Afternoon', range: 'noon – 5pm', from: 12, to: 17 },
  { key: 'evening', label: 'Evening', range: '5pm – 9pm', from: 17, to: 21 },
  { key: 'night', label: 'Night', range: '9pm – 4am', from: 21, to: 28 },
];

/**
 * When during the day this person actually prays.
 *
 * Keyed off the time a session was *started*, which is the moment the user
 * turned towards prayer; a session finished minutes later says less about the
 * shape of their day.
 */
export function buildTimeOfDay(sessions: PrayerSession[]): TimeOfDayBreakdown {
  const counts = new Map<TimeOfDayKey, number>(TIME_OF_DAY.map((bucket) => [bucket.key, 0]));
  let total = 0;

  for (const session of sessions) {
    if (!isCompletedPrayer(session)) continue;

    const hour = session.startedAt.getHours();
    // Hours before 4am belong to the night that began the evening before, so
    // they are shifted past the end of the day rather than opening a new one.
    const slot = hour < 4 ? hour + 24 : hour;
    const bucket = TIME_OF_DAY.find((entry) => slot >= entry.from && slot < entry.to);
    if (!bucket) continue;

    counts.set(bucket.key, (counts.get(bucket.key) ?? 0) + 1);
    total += 1;
  }

  const buckets: TimeOfDayBucket[] = TIME_OF_DAY.map((entry) => {
    const count = counts.get(entry.key) ?? 0;

    return {
      key: entry.key,
      label: entry.label,
      range: entry.range,
      count,
      share: total > 0 ? count / total : 0,
    };
  });

  // With no history there is no pattern to claim, and an arbitrary "peak" of
  // zero would read as a finding about the user that nothing supports.
  const peak = total === 0
    ? null
    : buckets.reduce((best, bucket) => (bucket.count > best.count ? bucket : best), buckets[0]);

  return { buckets, total, peak };
}

/** What the time-of-day breakdown says, for a reader who cannot see it. */
export function describeTimeOfDay(breakdown: TimeOfDayBreakdown): string {
  if (breakdown.total === 0) {
    return 'When you pray. No prayers recorded yet.';
  }

  const parts = breakdown.buckets
    .map((bucket) => `${bucket.label} ${bucket.count}`)
    .join(', ');

  return (
    `When you pray, across ${breakdown.total} prayer${breakdown.total === 1 ? '' : 's'}. ` +
    `${parts}. Most often: ${breakdown.peak?.label}.`
  );
}

/**
 * The hour by which a prayer has to be finished to count as a morning prayer.
 * Exclusive: a prayer that ends at 10:00 is not an early one.
 */
export const MORNING_CUTOFF_HOUR = 10;

/** How many early prayers in a row the morning_warrior badge asks for. */
export const MORNING_WARRIOR_RUN = 7;

/**
 * The longest run of consecutive prayers finished before the morning cutoff.
 *
 * "Consecutive" counts prayers, not days: any prayer that was abandoned or
 * finished later in the day ends the run, which is what makes the badge mean
 * a sustained habit rather than a tally of early prayers.
 */
export function longestMorningRun(sessions: PrayerSession[]): number {
  // Sessions arrive newest-first from the database, and the run only means
  // anything in the order the prayers happened.
  const inOrder = [...sessions].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime()
  );

  let run = 0;
  let longest = 0;

  for (const session of inOrder) {
    const finishedAt = session.completedAt ?? session.startedAt;
    const isEarly = isCompletedPrayer(session) && finishedAt.getHours() < MORNING_CUTOFF_HOUR;

    run = isEarly ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  return longest;
}

export type AchievementKey =
  | 'first_prayer'
  | 'streak_7'
  | 'hour_with_god'
  | 'morning_warrior'
  | 'prayers_100';

export interface Achievement {
  key: AchievementKey;
  title: string;
  /** What earns it, in the user's terms. */
  description: string;
  /** Ionicons glyph name. */
  icon: string;
  unlocked: boolean;
  /** How far towards the goal, 0 to 1. */
  progress: number;
  /** Where they stand, e.g. "4 of 7 days". */
  detail: string;
}

export interface AchievementInput {
  totalPrayers: number;
  currentStreak: number;
  totalMinutes: number;
  /** History the badge rules need to look through, newest or oldest first. */
  sessions: PrayerSession[];
}

/** Totals arrive from the server, so treat anything unusable as nothing. */
function safeCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function ratio(value: number, goal: number): number {
  return Math.min(1, Math.max(0, value / goal));
}

/**
 * Unlock state for every badge, in the order they are displayed.
 *
 * The approved plan writes the first badge as `totalPrayers === 1`. That is
 * read here as "at least one prayer": an exact match would re-lock the badge
 * the moment the user prayed a second time, which no one would read as
 * anything but a bug.
 */
export function computeAchievements(input: AchievementInput): Achievement[] {
  const totalPrayers = safeCount(input.totalPrayers);
  const currentStreak = safeCount(input.currentStreak);
  const totalMinutes = safeCount(input.totalMinutes);
  const morningRun = longestMorningRun(input.sessions ?? []);

  return [
    {
      key: 'first_prayer',
      title: 'First Prayer',
      description: 'Pray once',
      icon: 'leaf-outline',
      unlocked: totalPrayers >= 1,
      progress: ratio(totalPrayers, 1),
      detail: totalPrayers >= 1 ? 'Earned' : 'Your first prayer unlocks this',
    },
    {
      key: 'streak_7',
      title: 'Seven Days',
      description: 'A seven day streak',
      icon: 'flame-outline',
      unlocked: currentStreak >= 7,
      progress: ratio(currentStreak, 7),
      detail: currentStreak >= 7 ? 'Earned' : `${Math.min(currentStreak, 7)} of 7 days`,
    },
    {
      key: 'hour_with_god',
      title: 'An Hour With God',
      description: 'Sixty minutes in prayer',
      icon: 'hourglass-outline',
      unlocked: totalMinutes >= 60,
      progress: ratio(totalMinutes, 60),
      detail: totalMinutes >= 60 ? 'Earned' : `${Math.min(totalMinutes, 60)} of 60 minutes`,
    },
    {
      key: 'morning_warrior',
      title: 'Morning Warrior',
      description: 'Seven prayers in a row before 10am',
      icon: 'sunny-outline',
      unlocked: morningRun >= MORNING_WARRIOR_RUN,
      progress: ratio(morningRun, MORNING_WARRIOR_RUN),
      detail:
        morningRun >= MORNING_WARRIOR_RUN
          ? 'Earned'
          : `${morningRun} of ${MORNING_WARRIOR_RUN} early prayers in a row`,
    },
    {
      key: 'prayers_100',
      title: 'One Hundred',
      description: 'A hundred prayers',
      icon: 'trophy-outline',
      unlocked: totalPrayers >= 100,
      progress: ratio(totalPrayers, 100),
      detail: totalPrayers >= 100 ? 'Earned' : `${Math.min(totalPrayers, 100)} of 100 prayers`,
    },
  ];
}

export function countUnlocked(achievements: Achievement[]): number {
  return achievements.filter((badge) => badge.unlocked).length;
}
