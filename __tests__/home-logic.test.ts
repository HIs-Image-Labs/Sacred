import {
  ATTRIBUTION_WINDOW_MINUTES,
  buildDayPlan,
  formatClock,
  formatCountdown,
  formatElapsed,
  getDailyScripture,
  getFirstName,
  getFocus,
  getGreeting,
  getProtectionSummary,
  mondayFirstIndex,
  parseScheduleTime,
} from '@/lib/home';
import { PrayerScheduleItem, PrayerSession } from '@/types';

const TODAY = new Date(2026, 11, 7); // Monday, 7 Dec 2026

function at(hours: number, minutes = 0): Date {
  const date = new Date(TODAY);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function scheduleItem(
  id: string,
  name: string,
  time: string,
  overrides: Partial<PrayerScheduleItem> = {}
): PrayerScheduleItem {
  return { id, name, time, duration: 5, enabled: true, ...overrides };
}

function session(id: string, startedAt: Date, overrides: Partial<PrayerSession> = {}): PrayerSession {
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

describe('parseScheduleTime', () => {
  it('reads valid 24-hour times', () => {
    expect(parseScheduleTime('07:00')).toBe(420);
    expect(parseScheduleTime('00:00')).toBe(0);
    expect(parseScheduleTime('23:59')).toBe(1439);
  });

  it('rejects anything it cannot trust', () => {
    expect(parseScheduleTime('24:00')).toBeNull();
    expect(parseScheduleTime('07:60')).toBeNull();
    expect(parseScheduleTime('7am')).toBeNull();
    expect(parseScheduleTime('')).toBeNull();
    expect(parseScheduleTime(undefined)).toBeNull();
  });
});

describe('formatting', () => {
  it('formats clock times', () => {
    expect(formatClock(0)).toBe('12:00 AM');
    expect(formatClock(420)).toBe('7:00 AM');
    expect(formatClock(720)).toBe('12:00 PM');
    expect(formatClock(1305)).toBe('9:45 PM');
  });

  it('formats countdowns', () => {
    expect(formatCountdown(0)).toBe('now');
    expect(formatCountdown(-5)).toBe('now');
    expect(formatCountdown(23)).toBe('in 23m');
    expect(formatCountdown(60)).toBe('in 1h');
    expect(formatCountdown(125)).toBe('in 2h 5m');
  });

  it('formats elapsed session time', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(63)).toBe('1:03');
    expect(formatElapsed(3725)).toBe('1:02:05');
    expect(formatElapsed(-10)).toBe('0:00');
  });
});

describe('greeting', () => {
  it('changes with the hour', () => {
    expect(getGreeting(at(6))).toBe('Good morning');
    expect(getGreeting(at(13))).toBe('Good afternoon');
    expect(getGreeting(at(20))).toBe('Good evening');
  });

  it('takes the first name only', () => {
    expect(getFirstName('Abbot Tubeine')).toBe('Abbot');
    expect(getFirstName('  Abbot  ')).toBe('Abbot');
    expect(getFirstName('')).toBeNull();
    expect(getFirstName(undefined)).toBeNull();
  });
});

describe('buildDayPlan', () => {
  const schedule = [
    scheduleItem('1', 'Morning Prayer', '07:00'),
    scheduleItem('2', 'Noon Prayer', '12:00'),
    scheduleItem('3', 'Evening Prayer', '18:00'),
  ];

  it('counts a prayer near its slot as kept', () => {
    const plan = buildDayPlan(schedule, [session('a', at(7, 10))], at(9));

    expect(plan.scheduled[0].status).toBe('kept');
    expect(plan.scheduled[0].session?.id).toBe('a');
    expect(plan.keptCount).toBe(1);
    expect(plan.unscheduled).toHaveLength(0);
  });

  it('counts praying early as kept', () => {
    const plan = buildDayPlan(schedule, [session('a', at(6, 30))], at(9));
    expect(plan.scheduled[0].status).toBe('kept');
  });

  it('marks a passed prayer with no session as missed', () => {
    const plan = buildDayPlan(schedule, [], at(13));

    expect(plan.scheduled.map((entry) => entry.status)).toEqual([
      'missed',
      'missed',
      'upcoming',
    ]);
    expect(plan.missedCount).toBe(2);
  });

  it('leaves a prayer upcoming inside its grace window', () => {
    const plan = buildDayPlan(schedule, [], at(7, 20));
    expect(plan.scheduled[0].status).toBe('upcoming');
  });

  it('does not let one session satisfy two scheduled prayers', () => {
    const plan = buildDayPlan(schedule, [session('a', at(7, 5))], at(23));

    expect(plan.keptCount).toBe(1);
    expect(plan.scheduled[1].status).toBe('missed');
  });

  it('treats a far-off prayer as unscheduled rather than crediting a slot', () => {
    const far = at(7, ATTRIBUTION_WINDOW_MINUTES + 30);
    const plan = buildDayPlan(schedule, [session('a', far)], at(23));

    expect(plan.keptCount).toBe(0);
    expect(plan.unscheduled.map((entry) => entry.id)).toEqual(['a']);
  });

  it('gives a slot its closest session and bumps the rest to unscheduled', () => {
    const plan = buildDayPlan(
      schedule,
      [session('far', at(7, 45)), session('near', at(7, 2))],
      at(9)
    );

    expect(plan.scheduled[0].session?.id).toBe('near');
    expect(plan.unscheduled.map((entry) => entry.id)).toEqual(['far']);
  });

  it('ignores disabled and malformed schedule entries', () => {
    const plan = buildDayPlan(
      [
        scheduleItem('1', 'Off', '07:00', { enabled: false }),
        scheduleItem('2', 'Broken', 'later'),
        scheduleItem('3', 'Real', '12:00'),
      ],
      [],
      at(9)
    );

    expect(plan.scheduledCount).toBe(1);
    expect(plan.scheduled[0].item.name).toBe('Real');
  });
});

describe('getFocus', () => {
  const schedule = [
    scheduleItem('1', 'Morning Prayer', '07:00'),
    scheduleItem('2', 'Evening Prayer', '18:00'),
  ];

  it('puts a running session above everything else', () => {
    const plan = buildDayPlan(schedule, [], at(13));
    const focus = getFocus(plan, at(13), session('live', at(12, 58), { completed: false }));

    expect(focus.kind).toBe('in-session');
    if (focus.kind === 'in-session') {
      expect(focus.elapsedSeconds).toBe(120);
    }
  });

  it('surfaces the oldest missed prayer', () => {
    const plan = buildDayPlan(schedule, [], at(13));
    const focus = getFocus(plan, at(13), null);

    expect(focus.kind).toBe('missed');
    if (focus.kind === 'missed') {
      expect(focus.prayer.item.name).toBe('Morning Prayer');
    }
  });

  it('points at the next prayer when nothing is overdue', () => {
    const plan = buildDayPlan(schedule, [session('a', at(7))], at(17, 30));
    const focus = getFocus(plan, at(17, 30), null);

    expect(focus.kind).toBe('upcoming');
    if (focus.kind === 'upcoming') {
      expect(focus.prayer.item.name).toBe('Evening Prayer');
      expect(focus.minutesUntil).toBe(30);
    }
  });

  it('reports a finished day', () => {
    const plan = buildDayPlan(schedule, [session('a', at(7)), session('b', at(18))], at(20));
    const focus = getFocus(plan, at(20), null);

    expect(focus.kind).toBe('complete');
    if (focus.kind === 'complete') {
      expect(focus.keptCount).toBe(2);
    }
  });

  it('asks for a schedule when there is none', () => {
    expect(getFocus(buildDayPlan([], [], at(9)), at(9), null).kind).toBe('no-schedule');
  });
});

describe('getProtectionSummary', () => {
  it('separates app-triggered prayers from chosen ones', () => {
    const summary = getProtectionSummary(
      [
        session('a', at(7), { duration: 300, triggeredBy: 'app-token' }),
        session('b', at(12), { duration: 120, triggeredBy: null }),
      ],
      12
    );

    expect(summary).toEqual({ pausedCount: 12, interruptsToday: 1, minutesToday: 7 });
  });

  it('reads as empty with no sessions', () => {
    expect(getProtectionSummary([], 0)).toEqual({
      pausedCount: 0,
      interruptsToday: 0,
      minutesToday: 0,
    });
  });
});

describe('getDailyScripture', () => {
  it('is stable within a day and moves between days', () => {
    const morning = new Date(2026, 11, 7, 6, 0, 0);
    const night = new Date(2026, 11, 7, 23, 0, 0);
    const tomorrow = new Date(2026, 11, 8, 6, 0, 0);

    expect(getDailyScripture(morning)).toBe(getDailyScripture(night));
    expect(getDailyScripture(tomorrow)).not.toBe(getDailyScripture(morning));
  });
});

describe('mondayFirstIndex', () => {
  it('maps Sunday to the end of the week', () => {
    expect(mondayFirstIndex(new Date(2026, 11, 7))).toBe(0); // Monday
    expect(mondayFirstIndex(new Date(2026, 11, 12))).toBe(5); // Saturday
    expect(mondayFirstIndex(new Date(2026, 11, 13))).toBe(6); // Sunday
  });
});
