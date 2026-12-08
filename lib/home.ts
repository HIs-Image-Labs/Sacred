import { PrayerScheduleItem, PrayerSession, Scripture } from '@/types';
import { scriptures } from '@/constants/prayers';

/**
 * Pure helpers behind the Home screen.
 *
 * Everything here is a function of (schedule, sessions, now) with no store,
 * no navigation and no I/O, so the screen's logic can be tested directly.
 */

export const MINUTES_IN_DAY = 24 * 60;

/**
 * How far from its scheduled time a session may start and still count as that
 * prayer. Wide enough that praying early or running late still counts.
 */
export const ATTRIBUTION_WINDOW_MINUTES = 90;

/** How long after its time a scheduled prayer waits before it reads as missed. */
export const MISSED_AFTER_MINUTES = 30;

/** Minutes since midnight for an "HH:mm" time, or null when unparseable. */
export function parseScheduleTime(time: string | undefined | null): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((time ?? '').trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;

  return hours * 60 + minutes;
}

export function minutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** "7:00 AM" from minutes since midnight. */
export function formatClock(minutes: number): string {
  const normalized = ((minutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;

  return `${hours12}:${mins.toString().padStart(2, '0')} ${period}`;
}

/** "now" / "in 23m" / "in 2h 5m" */
export function formatCountdown(minutesUntil: number): string {
  if (minutesUntil <= 0) return 'now';
  if (minutesUntil < 60) return `in ${minutesUntil}m`;

  const hours = Math.floor(minutesUntil / 60);
  const mins = minutesUntil % 60;

  return mins === 0 ? `in ${hours}h` : `in ${hours}h ${mins}m`;
}

/** "4:23" / "1:02:05" — elapsed time of a session in progress. */
export function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** The part of a display name we greet someone by. */
export function getFirstName(fullName: string | undefined | null): string | null {
  const first = (fullName ?? '').trim().split(/\s+/)[0];
  return first ? first : null;
}

export type ScheduleStatus = 'kept' | 'missed' | 'upcoming';

export interface ScheduledPrayer {
  item: PrayerScheduleItem;
  /** Scheduled time, minutes since midnight. */
  minutes: number;
  /** The session that fulfilled it, when one did. */
  session: PrayerSession | null;
  status: ScheduleStatus;
}

export interface DayPlan {
  scheduled: ScheduledPrayer[];
  /** Today's sessions that no scheduled prayer claimed. */
  unscheduled: PrayerSession[];
  keptCount: number;
  missedCount: number;
  scheduledCount: number;
}

/**
 * Matches today's sessions to the scheduled prayers they most likely fulfilled.
 *
 * Sessions carry no schedule id, so attribution is by clock proximity: each
 * session goes to the nearest enabled scheduled prayer within
 * ATTRIBUTION_WINDOW_MINUTES, and each scheduled prayer keeps only its closest
 * session. Anything left over is an unscheduled prayer the user chose to pray.
 */
export function buildDayPlan(
  schedule: PrayerScheduleItem[],
  sessions: PrayerSession[],
  now: Date
): DayPlan {
  const enabled = schedule
    .filter((item) => item.enabled)
    .map((item) => ({ item, minutes: parseScheduleTime(item.time) }))
    .filter((entry): entry is { item: PrayerScheduleItem; minutes: number } => entry.minutes !== null)
    .sort((a, b) => a.minutes - b.minutes);

  const claimed = new Map<string, { session: PrayerSession; distance: number }>();
  const unscheduled: PrayerSession[] = [];

  for (const session of sessions) {
    const sessionMinutes = minutesSinceMidnight(session.startedAt);

    let nearest: { id: string; distance: number } | null = null;
    for (const entry of enabled) {
      const distance = Math.abs(sessionMinutes - entry.minutes);
      if (distance > ATTRIBUTION_WINDOW_MINUTES) continue;
      if (!nearest || distance < nearest.distance) {
        nearest = { id: entry.item.id, distance };
      }
    }

    if (!nearest) {
      unscheduled.push(session);
      continue;
    }

    const existing = claimed.get(nearest.id);
    if (!existing) {
      claimed.set(nearest.id, { session, distance: nearest.distance });
    } else if (nearest.distance < existing.distance) {
      // This session fits the slot better; the previous one becomes a bonus prayer.
      claimed.set(nearest.id, { session, distance: nearest.distance });
      unscheduled.push(existing.session);
    } else {
      unscheduled.push(session);
    }
  }

  const nowMinutes = minutesSinceMidnight(now);

  const scheduled: ScheduledPrayer[] = enabled.map(({ item, minutes }) => {
    const match = claimed.get(item.id);
    const status: ScheduleStatus = match
      ? 'kept'
      : nowMinutes > minutes + MISSED_AFTER_MINUTES
        ? 'missed'
        : 'upcoming';

    return { item, minutes, session: match?.session ?? null, status };
  });

  return {
    scheduled,
    unscheduled: unscheduled.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime()),
    keptCount: scheduled.filter((entry) => entry.status === 'kept').length,
    missedCount: scheduled.filter((entry) => entry.status === 'missed').length,
    scheduledCount: scheduled.length,
  };
}

export type Focus =
  | { kind: 'no-schedule' }
  | { kind: 'in-session'; startedAt: Date; elapsedSeconds: number }
  | { kind: 'missed'; prayer: ScheduledPrayer }
  | { kind: 'upcoming'; prayer: ScheduledPrayer; minutesUntil: number }
  | { kind: 'complete'; keptCount: number };

/**
 * The single thing the Home screen should be asking the user to do right now.
 *
 * Priority: a prayer in progress, then the oldest missed prayer, then the next
 * one due, then a finished day.
 */
export function getFocus(
  plan: DayPlan,
  now: Date,
  currentPrayer: PrayerSession | null
): Focus {
  if (currentPrayer) {
    return {
      kind: 'in-session',
      startedAt: currentPrayer.startedAt,
      elapsedSeconds: Math.floor((now.getTime() - currentPrayer.startedAt.getTime()) / 1000),
    };
  }

  if (plan.scheduledCount === 0) {
    return { kind: 'no-schedule' };
  }

  const missed = plan.scheduled.find((entry) => entry.status === 'missed');
  if (missed) {
    return { kind: 'missed', prayer: missed };
  }

  const nowMinutes = minutesSinceMidnight(now);
  const upcoming = plan.scheduled.find((entry) => entry.status === 'upcoming');
  if (upcoming) {
    return {
      kind: 'upcoming',
      prayer: upcoming,
      minutesUntil: Math.max(0, upcoming.minutes - nowMinutes),
    };
  }

  return { kind: 'complete', keptCount: plan.keptCount };
}

/**
 * The verse for a given calendar day.
 *
 * Keyed to the local date so it is stable all day and the same for every
 * render, rather than random per mount.
 */
export function getDailyScripture(date: Date, list: Scripture[] = scriptures): Scripture {
  const dayIndex = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );

  return list[((dayIndex % list.length) + list.length) % list.length];
}

export interface ProtectionSummary {
  /** Apps, categories and sites the user has chosen to pause. */
  pausedCount: number;
  /** Sessions today that an app block triggered, rather than the user choosing. */
  interruptsToday: number;
  /** Minutes spent in prayer today. */
  minutesToday: number;
}

export function getProtectionSummary(
  sessions: PrayerSession[],
  pausedCount: number
): ProtectionSummary {
  const totalSeconds = sessions.reduce((sum, session) => sum + (session.duration || 0), 0);

  return {
    pausedCount,
    interruptsToday: sessions.filter((session) => Boolean(session.triggeredBy)).length,
    minutesToday: Math.round(totalSeconds / 60),
  };
}

/** Index into a Monday-first week array for a given date. */
export function mondayFirstIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}
