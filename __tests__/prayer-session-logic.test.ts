/** Pure logic behind the prayer session screens. */
import {
  DEFAULT_PRAYER_MINUTES,
  MINIMUM_PRAYER_SECONDS,
  EXTEND_BY_SECONDS,
  secondsToStoredMinutes,
  storedMinutesToSeconds,
  formatTimer,
  formatDurationPhrase,
  getSessionProgress,
  extendTarget,
  getPendingScheduledPrayer,
  getScheduledDurationMinutes,
  toMondayFirstWeek,
  buildNativePrayerRecord,
} from '@/lib/prayerSession';
import { PrayerScheduleItem, PrayerSession } from '@/types';

const at = (hours: number, minutes = 0) => new Date(2026, 0, 15, hours, minutes, 0, 0);

const schedule = (overrides: Partial<PrayerScheduleItem> = {}): PrayerScheduleItem => ({
  id: 'morning',
  name: 'Morning Prayer',
  time: '07:00',
  duration: 5,
  enabled: true,
  ...overrides,
});

const session = (startedAt: Date, duration = 300): PrayerSession => ({
  id: 's1',
  startedAt,
  completedAt: new Date(startedAt.getTime() + duration * 1000),
  duration,
  triggeredBy: null,
  completed: true,
});

describe('duration units', () => {
  it('keeps a sub-minute prayer instead of storing it as zero minutes', () => {
    expect(secondsToStoredMinutes(50)).toBe(1);
    expect(secondsToStoredMinutes(30)).toBe(1);
    expect(secondsToStoredMinutes(1)).toBe(1);
  });

  it('stores nothing for a prayer of no length', () => {
    expect(secondsToStoredMinutes(0)).toBe(0);
    expect(secondsToStoredMinutes(-10)).toBe(0);
  });

  it('rounds to the nearest stored minute', () => {
    expect(secondsToStoredMinutes(89)).toBe(1);
    expect(secondsToStoredMinutes(90)).toBe(2);
    expect(secondsToStoredMinutes(300)).toBe(5);
  });

  it('reads stored minutes back as seconds', () => {
    expect(storedMinutesToSeconds(5)).toBe(300);
    expect(storedMinutesToSeconds(0)).toBe(0);
    expect(storedMinutesToSeconds(undefined)).toBe(0);
  });
});

describe('formatTimer', () => {
  it('counts in minutes and seconds', () => {
    expect(formatTimer(0)).toBe('0:00');
    expect(formatTimer(9)).toBe('0:09');
    expect(formatTimer(75)).toBe('1:15');
    expect(formatTimer(600)).toBe('10:00');
  });

  it('never shows a negative timer', () => {
    expect(formatTimer(-5)).toBe('0:00');
  });
});

describe('formatDurationPhrase', () => {
  it('says nothing when no session was recorded', () => {
    expect(formatDurationPhrase(null)).toBeNull();
    expect(formatDurationPhrase(undefined)).toBeNull();
  });

  it('does not round a sub-minute prayer down to "0 minutes"', () => {
    expect(formatDurationPhrase(45)).toBe('Less than a minute');
  });

  it('uses the singular for a single minute', () => {
    expect(formatDurationPhrase(60)).toBe('1 minute');
    expect(formatDurationPhrase(119)).toBe('1 minute');
  });

  it('uses the plural beyond a minute', () => {
    expect(formatDurationPhrase(120)).toBe('2 minutes');
    expect(formatDurationPhrase(305)).toBe('5 minutes');
  });
});

describe('getSessionProgress', () => {
  it('measures progress against the prayer\'s own length, not a fixed two minutes', () => {
    // A five minute prayer is halfway at 150s, not finished at 120s.
    expect(getSessionProgress(150, 300)).toBeCloseTo(0.5);
    expect(getSessionProgress(120, 300)).toBeCloseTo(0.4);
  });

  it('clamps to the full bar and never goes negative', () => {
    expect(getSessionProgress(900, 300)).toBe(1);
    expect(getSessionProgress(-5, 300)).toBe(0);
  });

  it('reads as complete when there is no target to reach', () => {
    expect(getSessionProgress(10, 0)).toBe(1);
  });
});

describe('extendTarget', () => {
  it('adds time to a prayer still within its target', () => {
    expect(extendTarget(300, 100)).toBe(300 + EXTEND_BY_SECONDS);
  });

  it('adds time from now when the target has already passed', () => {
    // Otherwise extending a prayer that has run long would add no time at all.
    expect(extendTarget(300, 420)).toBe(420 + EXTEND_BY_SECONDS);
  });

  it('accepts a custom amount', () => {
    expect(extendTarget(300, 0, 60)).toBe(360);
  });
});

describe('getPendingScheduledPrayer', () => {
  it('picks the prayer that is due, so its length can be shown before it starts', () => {
    const pending = getPendingScheduledPrayer([schedule({ duration: 12 })], [], at(6, 30));

    expect(pending?.item.id).toBe('morning');
    expect(getScheduledDurationMinutes(pending)).toBe(12);
  });

  it('picks a missed prayer the user can still keep', () => {
    const pending = getPendingScheduledPrayer([schedule({ duration: 8 })], [], at(9));

    expect(pending?.item.id).toBe('morning');
    expect(getScheduledDurationMinutes(pending)).toBe(8);
  });

  it('has no pending prayer once the day is kept', () => {
    const pending = getPendingScheduledPrayer([schedule()], [session(at(7))], at(9));

    expect(pending).toBeNull();
    expect(getScheduledDurationMinutes(pending)).toBe(DEFAULT_PRAYER_MINUTES);
  });

  it('has no pending prayer when nothing is scheduled', () => {
    expect(getPendingScheduledPrayer([], [], at(9))).toBeNull();
  });

  it('falls back to the default length when the schedule has none', () => {
    const pending = getPendingScheduledPrayer(
      [{ ...schedule(), duration: undefined as unknown as number }],
      [],
      at(6, 30)
    );

    expect(getScheduledDurationMinutes(pending)).toBe(DEFAULT_PRAYER_MINUTES);
  });
});

describe('toMondayFirstWeek', () => {
  it('rotates a Sunday-first week from the database to Monday-first', () => {
    expect(toMondayFirstWeek([7, 1, 2, 3, 4, 5, 6])).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('returns an empty week for anything that is not a full week', () => {
    expect(toMondayFirstWeek(undefined)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(toMondayFirstWeek([1, 2])).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('session constants', () => {
  it('keeps the shortest prayer that counts, and the default prayer length', () => {
    expect(MINIMUM_PRAYER_SECONDS).toBe(30);
    expect(DEFAULT_PRAYER_MINUTES).toBe(5);
  });
});

describe('buildNativePrayerRecord', () => {
  const completedAt = at(7, 10);

  it('measures a prayer the native overlay finished in seconds', () => {
    const record = buildNativePrayerRecord([schedule({ duration: 10 })], 'morning', completedAt);

    expect(record.duration).toBe(600);
    expect(record.startedAt).toEqual(new Date(completedAt.getTime() - 600_000));
    expect(record.completedAt).toBe(completedAt);
    expect(record).toMatchObject({ triggeredBy: 'morning', completed: true, mode: 'silent' });
  });

  it('falls back to the default length for a schedule it cannot find', () => {
    const record = buildNativePrayerRecord([], 'gone', completedAt);

    expect(record.duration).toBe(DEFAULT_PRAYER_MINUTES * 60);
  });
});
