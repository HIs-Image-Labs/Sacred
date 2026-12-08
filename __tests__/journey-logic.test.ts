/**
 * Pure logic behind the Journey screen.
 *
 * Journey owns history, so almost everything here is a function of
 * (sessions, today) and can be pinned down exactly.
 */
import {
  buildHeatCalendar,
  buildTimeOfDay,
  computeAchievements,
  countUnlocked,
  describeHeatCalendar,
  describeTimeOfDay,
  formatTotalTime,
  heatLevel,
  historyWindowStart,
  localDayKey,
  longestMorningRun,
} from '@/lib/journey';
import { PrayerSession } from '@/types';

describe('formatTotalTime', () => {
  it('reads naturally below an hour', () => {
    expect(formatTotalTime(0)).toBe('0m');
    expect(formatTotalTime(1)).toBe('1m');
    expect(formatTotalTime(23)).toBe('23m');
    expect(formatTotalTime(59)).toBe('59m');
  });

  it('drops a zero minute remainder on whole hours', () => {
    expect(formatTotalTime(60)).toBe('1h');
    expect(formatTotalTime(120)).toBe('2h');
  });

  it('keeps hours and minutes together otherwise', () => {
    expect(formatTotalTime(61)).toBe('1h 1m');
    expect(formatTotalTime(150)).toBe('2h 30m');
  });

  it('never shows a negative or fractional total', () => {
    expect(formatTotalTime(-5)).toBe('0m');
    expect(formatTotalTime(90.7)).toBe('1h 30m');
    expect(formatTotalTime(Number.NaN)).toBe('0m');
  });
});

// Monday, 7 Dec 2026 — the same anchor the Home tests use.
const TODAY = new Date(2026, 11, 7, 12, 0, 0);

function session(
  id: string,
  startedAt: Date,
  overrides: Partial<PrayerSession> = {}
): PrayerSession {
  return {
    id,
    startedAt,
    completedAt: startedAt,
    duration: 300,
    triggeredBy: null,
    completed: true,
    ...overrides,
  };
}

/** A date `days` before TODAY, at the given hour. */
function daysAgo(days: number, hour = 9): Date {
  const date = new Date(TODAY);
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

describe('heatLevel', () => {
  it('gives a day with no prayers no intensity at all', () => {
    expect(heatLevel(0)).toBe(0);
  });

  it('rises one step per prayer and caps at the top step', () => {
    expect(heatLevel(1)).toBe(1);
    expect(heatLevel(2)).toBe(2);
    expect(heatLevel(3)).toBe(3);
    expect(heatLevel(4)).toBe(4);
    expect(heatLevel(9)).toBe(4);
  });

  it('treats nonsense counts as nothing rather than guessing', () => {
    expect(heatLevel(-2)).toBe(0);
    expect(heatLevel(Number.NaN)).toBe(0);
  });
});

describe('buildHeatCalendar', () => {
  it('covers the asked-for number of whole Monday-first weeks', () => {
    const calendar = buildHeatCalendar([], TODAY, 12);

    expect(calendar.weeks).toHaveLength(12);
    expect(calendar.weeks.every((week) => week.length === 7)).toBe(true);
    // Oldest week first, and every week starts on a Monday.
    expect(calendar.weeks.every((week) => week[0].date.getDay() === 1)).toBe(true);
    expect(calendar.weeks[0][0].key).toBe('2026-09-21');
    expect(calendar.weeks[11][0].key).toBe('2026-12-07');
  });

  it('counts each day’s prayers into its own cell', () => {
    const calendar = buildHeatCalendar(
      [
        session('a', daysAgo(0, 7)),
        session('b', daysAgo(0, 18)),
        session('c', daysAgo(3, 7)),
      ],
      TODAY
    );

    const today = calendar.weeks[11][0];
    expect(today.count).toBe(2);
    expect(today.level).toBe(2);
    expect(today.isToday).toBe(true);

    // Three days before Monday is the Friday of the previous week.
    const friday = calendar.weeks[10][4];
    expect(friday.key).toBe('2026-12-04');
    expect(friday.count).toBe(1);
  });

  it('leaves a day with no prayers empty instead of nearly empty', () => {
    const calendar = buildHeatCalendar([], TODAY);

    expect(calendar.weeks.flat().every((day) => day.count === 0 && day.level === 0)).toBe(true);
    expect(calendar.totalPrayers).toBe(0);
    expect(calendar.activeDays).toBe(0);
  });

  it('marks the rest of this week as not yet happened', () => {
    const calendar = buildHeatCalendar([], TODAY);
    const thisWeek = calendar.weeks[11];

    expect(thisWeek[0].future).toBe(false); // today, Monday
    expect(thisWeek.slice(1).every((day) => day.future)).toBe(true);
    // 12 weeks of 7 days, minus the six days of this week still to come.
    expect(calendar.elapsedDays).toBe(78);
  });

  it('ignores prayers outside the window and sessions that were abandoned', () => {
    const calendar = buildHeatCalendar(
      [
        session('old', daysAgo(200)),
        session('abandoned', daysAgo(1), { completed: false, completedAt: null }),
        session('kept', daysAgo(1)),
      ],
      TODAY
    );

    expect(calendar.totalPrayers).toBe(1);
    expect(calendar.activeDays).toBe(1);
    expect(calendar.busiestCount).toBe(1);
  });

  it('labels a column each time the month turns over', () => {
    const calendar = buildHeatCalendar([], TODAY, 12);

    // The window opens in September and runs through to December.
    expect(calendar.monthLabels[0]).toEqual({ weekIndex: 0, label: 'Sep' });
    expect(calendar.monthLabels.map((entry) => entry.label)).toEqual([
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
  });
});

describe('describeHeatCalendar', () => {
  it('summarises the whole grid for a screen reader', () => {
    const calendar = buildHeatCalendar(
      [session('a', daysAgo(1)), session('b', daysAgo(1, 18)), session('c', daysAgo(10))],
      TODAY
    );

    expect(describeHeatCalendar(calendar)).toBe(
      'Prayer history for the last 12 weeks. Prayed on 2 of 78 days, 3 prayers in all. Busiest day: 2 prayers.'
    );
  });

  it('says plainly when there is no history yet', () => {
    expect(describeHeatCalendar(buildHeatCalendar([], TODAY))).toBe(
      'Prayer history for the last 12 weeks. No prayers recorded yet.'
    );
  });
});

describe('buildTimeOfDay', () => {
  it('puts each prayer in the part of the day it was started in', () => {
    const breakdown = buildTimeOfDay([
      session('a', daysAgo(1, 5)), // early morning
      session('b', daysAgo(1, 9)), // morning
      session('c', daysAgo(2, 9)),
      session('d', daysAgo(2, 14)), // afternoon
      session('e', daysAgo(3, 19)), // evening
      session('f', daysAgo(4, 23)), // night
      session('g', daysAgo(4, 2)), // night, after midnight
    ]);

    expect(breakdown.total).toBe(7);
    expect(breakdown.buckets.map((bucket) => [bucket.key, bucket.count])).toEqual([
      ['early', 1],
      ['morning', 2],
      ['afternoon', 1],
      ['evening', 1],
      ['night', 2],
    ]);
  });

  it('names the part of the day this person prays in most', () => {
    const breakdown = buildTimeOfDay([
      session('a', daysAgo(1, 6)),
      session('b', daysAgo(2, 6)),
      session('c', daysAgo(3, 19)),
    ]);

    expect(breakdown.peak?.key).toBe('early');
    expect(breakdown.buckets[0].share).toBeCloseTo(2 / 3);
  });

  it('counts only prayers that actually happened', () => {
    const breakdown = buildTimeOfDay([
      session('a', daysAgo(1, 9)),
      session('b', daysAgo(1, 9), { completed: false, completedAt: null }),
    ]);

    expect(breakdown.total).toBe(1);
  });

  it('claims no pattern when there is no history', () => {
    const breakdown = buildTimeOfDay([]);

    expect(breakdown.total).toBe(0);
    expect(breakdown.peak).toBeNull();
    expect(breakdown.buckets.every((bucket) => bucket.count === 0 && bucket.share === 0)).toBe(
      true
    );
  });
});

describe('describeTimeOfDay', () => {
  it('reads out the shape of the day', () => {
    const breakdown = buildTimeOfDay([
      session('a', daysAgo(1, 9)),
      session('b', daysAgo(2, 9)),
      session('c', daysAgo(3, 19)),
    ]);

    expect(describeTimeOfDay(breakdown)).toBe(
      'When you pray, across 3 prayers. Early morning 0, Morning 2, Afternoon 0, Evening 1, Night 0. Most often: Morning.'
    );
  });

  it('says plainly when there is nothing to break down', () => {
    expect(describeTimeOfDay(buildTimeOfDay([]))).toBe(
      'When you pray. No prayers recorded yet.'
    );
  });
});

describe('longestMorningRun', () => {
  it('counts nothing without sessions', () => {
    expect(longestMorningRun([])).toBe(0);
  });

  it('counts a run of prayers finished before 10am', () => {
    const sessions = [0, 1, 2, 3, 4, 5, 6].map((offset) =>
      session(`m${offset}`, daysAgo(offset, 7))
    );

    expect(longestMorningRun(sessions)).toBe(7);
  });

  it('starts over at the first prayer outside the morning', () => {
    const sessions = [
      session('a', daysAgo(8, 7)),
      session('b', daysAgo(7, 7)),
      session('c', daysAgo(6, 7)),
      session('d', daysAgo(5, 7)),
      session('late', daysAgo(4, 15)),
      session('e', daysAgo(3, 7)),
      session('f', daysAgo(2, 7)),
      session('g', daysAgo(1, 7)),
    ];

    expect(longestMorningRun(sessions)).toBe(4);
  });

  it('reads sessions in time order whatever order they arrive in', () => {
    const sessions = [
      session('third', daysAgo(1, 7)),
      session('first', daysAgo(3, 7)),
      session('late', daysAgo(2, 15)),
    ];

    expect(longestMorningRun(sessions)).toBe(1);
  });

  it('breaks the run on an abandoned session', () => {
    const sessions = [
      session('a', daysAgo(3, 7)),
      session('abandoned', daysAgo(2, 7), { completed: false, completedAt: null }),
      session('b', daysAgo(1, 7)),
    ];

    expect(longestMorningRun(sessions)).toBe(1);
  });

  it('counts the time the prayer finished, and 10am itself is too late', () => {
    const startedEarlyFinishedLate = session('a', daysAgo(1, 9), {
      completedAt: new Date(2026, 11, 6, 10, 0, 0),
    });

    expect(longestMorningRun([startedEarlyFinishedLate])).toBe(0);
  });
});

describe('computeAchievements', () => {
  const EMPTY = { totalPrayers: 0, currentStreak: 0, totalMinutes: 0, sessions: [] };

  function keyed(input: Parameters<typeof computeAchievements>[0]) {
    return Object.fromEntries(
      computeAchievements(input).map((badge) => [badge.key, badge])
    );
  }

  it('offers every badge locked on a brand-new account', () => {
    const badges = computeAchievements(EMPTY);

    expect(badges.map((badge) => badge.key)).toEqual([
      'first_prayer',
      'streak_7',
      'hour_with_god',
      'morning_warrior',
      'prayers_100',
    ]);
    expect(badges.every((badge) => badge.unlocked === false)).toBe(true);
    expect(badges.every((badge) => badge.progress === 0)).toBe(true);
    expect(countUnlocked(badges)).toBe(0);
  });

  it('unlocks the first prayer and keeps it unlocked afterwards', () => {
    expect(keyed({ ...EMPTY, totalPrayers: 1 }).first_prayer.unlocked).toBe(true);
    expect(keyed({ ...EMPTY, totalPrayers: 40 }).first_prayer.unlocked).toBe(true);
  });

  it('unlocks a seven day streak only at seven days', () => {
    expect(keyed({ ...EMPTY, currentStreak: 6 }).streak_7.unlocked).toBe(false);
    expect(keyed({ ...EMPTY, currentStreak: 6 }).streak_7.progress).toBeCloseTo(6 / 7);
    expect(keyed({ ...EMPTY, currentStreak: 7 }).streak_7.unlocked).toBe(true);
    expect(keyed({ ...EMPTY, currentStreak: 9 }).streak_7.progress).toBe(1);
  });

  it('unlocks a hundred prayers at a hundred', () => {
    expect(keyed({ ...EMPTY, totalPrayers: 99 }).prayers_100.unlocked).toBe(false);
    expect(keyed({ ...EMPTY, totalPrayers: 100 }).prayers_100.unlocked).toBe(true);
  });

  it('unlocks an hour with God at sixty minutes', () => {
    expect(keyed({ ...EMPTY, totalMinutes: 59 }).hour_with_god.unlocked).toBe(false);
    expect(keyed({ ...EMPTY, totalMinutes: 60 }).hour_with_god.unlocked).toBe(true);
  });

  it('unlocks morning warrior on seven straight prayers before 10am', () => {
    const mornings = (count: number) =>
      Array.from({ length: count }, (_, index) => session(`m${index}`, daysAgo(index, 7)));

    const six = keyed({ ...EMPTY, totalPrayers: 6, sessions: mornings(6) }).morning_warrior;
    expect(six.unlocked).toBe(false);
    expect(six.detail).toBe('6 of 7 early prayers in a row');

    expect(
      keyed({ ...EMPTY, totalPrayers: 7, sessions: mornings(7) }).morning_warrior.unlocked
    ).toBe(true);
  });

  it('never reports progress past the goal, or on nonsense totals', () => {
    const badges = computeAchievements({
      totalPrayers: Number.NaN,
      currentStreak: -4,
      totalMinutes: 5000,
      sessions: [],
    });

    expect(badges.every((badge) => badge.progress >= 0 && badge.progress <= 1)).toBe(true);
    expect(countUnlocked(badges)).toBe(1); // only the hour with God
  });
});

describe('historyWindowStart', () => {
  it('starts at the Monday that opens the oldest week shown', () => {
    // 12 weeks back from the week of Monday 7 Dec 2026.
    expect(localDayKey(historyWindowStart(TODAY, 12))).toBe('2026-09-21');
  });

  it('opens the window at midnight so the whole first day is included', () => {
    const start = historyWindowStart(TODAY, 4);

    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getSeconds()).toBe(0);
    expect(start.getMilliseconds()).toBe(0);
  });

  it('counts back from whichever weekday today is', () => {
    const sunday = new Date(2026, 11, 13, 23, 30);

    expect(localDayKey(historyWindowStart(sunday, 1))).toBe('2026-12-07');
  });
});
