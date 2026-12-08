/**
 * The rules behind the Home screen's quick "add a prayer time" sheet.
 *
 * The sheet this replaces silently threw work away: choosing "Once" did
 * nothing at all, and new ids came from the schedule's length, so adding a
 * prayer after a delete reused an id another prayer still held. These tests
 * pin down the opposite: every rejection says why, and an id is never reused.
 */
import { PrayerScheduleItem } from '@/types';
import {
  DEFAULT_QUICK_SCHEDULE_DURATION,
  QUICK_SCHEDULE_DURATIONS,
  appendScheduleItem,
  buildQuickScheduleItem,
  defaultQuickScheduleDuration,
  makeScheduleItemId,
  nextQuarterHour,
  removeScheduleItem,
  replaceScheduleItem,
  toScheduleTime,
} from '@/lib/quickSchedule';

function item(overrides: Partial<PrayerScheduleItem> = {}): PrayerScheduleItem {
  return {
    id: 'x',
    name: 'Morning Prayer',
    time: '07:00',
    duration: 5,
    enabled: true,
    ...overrides,
  };
}

/** The ids the old length-derived scheme produced, so a collision is reachable. */
const numberedSchedule = [
  item({ id: '1', name: 'Morning Prayer', time: '07:00' }),
  item({ id: '2', name: 'Midday Prayer', time: '12:00' }),
  item({ id: '3', name: 'Evening Prayer', time: '18:00' }),
];

describe('toScheduleTime', () => {
  it('writes a picked time as the "HH:mm" the schedule stores', () => {
    expect(toScheduleTime(new Date(2026, 11, 7, 6, 5))).toBe('06:05');
  });

  it('keeps afternoon times on the 24-hour clock', () => {
    expect(toScheduleTime(new Date(2026, 11, 7, 18, 30))).toBe('18:30');
  });
});

describe('nextQuarterHour', () => {
  it('rounds a time part-way through a quarter up to the next one', () => {
    expect(nextQuarterHour(new Date(2026, 11, 7, 6, 32, 40))).toEqual(
      new Date(2026, 11, 7, 6, 45, 0, 0)
    );
  });

  it('leaves a time already on the quarter alone', () => {
    expect(nextQuarterHour(new Date(2026, 11, 7, 6, 30, 0, 0))).toEqual(
      new Date(2026, 11, 7, 6, 30, 0, 0)
    );
  });

  it('rolls past the hour rather than landing on :60', () => {
    expect(nextQuarterHour(new Date(2026, 11, 7, 6, 50))).toEqual(
      new Date(2026, 11, 7, 7, 0, 0, 0)
    );
  });
});

describe('makeScheduleItemId', () => {
  it('does not reuse an id still in the schedule after a delete', () => {
    // The old scheme was (length + 1): deleting the middle prayer left ids
    // 1 and 3 with a length of 2, so the next prayer was handed id '3'.
    const afterDelete = removeScheduleItem(numberedSchedule, '2');

    const id = makeScheduleItemId(afterDelete);

    expect(afterDelete.map((entry) => entry.id)).toEqual(['1', '3']);
    expect(afterDelete.some((entry) => entry.id === id)).toBe(false);
  });

  it('gives two prayers added in the same millisecond different ids', () => {
    const first = makeScheduleItemId([]);
    const second = makeScheduleItemId([]);

    expect(second).not.toBe(first);
  });

  it('steps past an id that is already taken', () => {
    const taken = makeScheduleItemId([]);

    expect(makeScheduleItemId([item({ id: taken })])).not.toBe(taken);
  });
});

describe('defaultQuickScheduleDuration', () => {
  it('falls back to the schedule modal default for an empty schedule', () => {
    expect(defaultQuickScheduleDuration([])).toBe(DEFAULT_QUICK_SCHEDULE_DURATION);
  });

  it('offers the length the user already uses most', () => {
    const schedule = [
      item({ id: 'a', duration: 20 }),
      item({ id: 'b', duration: 10 }),
      item({ id: 'c', duration: 20 }),
    ];

    expect(defaultQuickScheduleDuration(schedule)).toBe(20);
  });

  it('ignores a stored length the picker cannot offer', () => {
    expect(defaultQuickScheduleDuration([item({ duration: 7 })])).toBe(
      DEFAULT_QUICK_SCHEDULE_DURATION
    );
    expect(QUICK_SCHEDULE_DURATIONS).not.toContain(7);
  });
});

describe('buildQuickScheduleItem', () => {
  it('builds an enabled daily prayer from a filled-in draft', () => {
    const result = buildQuickScheduleItem(
      { name: '  Evening Prayer  ', time: '18:30', duration: 10 },
      []
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.item).toMatchObject({
      name: 'Evening Prayer',
      time: '18:30',
      duration: 10,
      enabled: true,
    });
    expect(result.item.id).toBeTruthy();
  });

  it('refuses a prayer with no name', () => {
    const result = buildQuickScheduleItem({ name: '   ', time: '18:30', duration: 10 }, []);

    expect(result).toEqual({ ok: false, error: 'Give this prayer time a name.' });
  });

  it('refuses a time the schedule cannot read', () => {
    const result = buildQuickScheduleItem({ name: 'Vigil', time: '25:61', duration: 10 }, []);

    expect(result).toEqual({ ok: false, error: 'Choose a time for this prayer.' });
  });

  it('names the prayer that already holds the time', () => {
    const result = buildQuickScheduleItem(
      { name: 'Vespers', time: '18:00', duration: 10 },
      numberedSchedule
    );

    expect(result).toEqual({
      ok: false,
      error: 'Evening Prayer is already set for 6:00 PM.',
    });
  });

  it('spots a clash with a prayer the user switched off, which still holds the time', () => {
    const result = buildQuickScheduleItem(
      { name: 'Vespers', time: '18:00', duration: 10 },
      [item({ id: 'off', name: 'Evening Prayer', time: '18:00', enabled: false })]
    );

    expect(result.ok).toBe(false);
  });

  it('refuses a length no prayer could last', () => {
    const result = buildQuickScheduleItem({ name: 'Vigil', time: '18:30', duration: 0 }, []);

    expect(result).toEqual({ ok: false, error: 'Choose how long this prayer should last.' });
  });

  it('gives the new prayer an id no existing prayer holds', () => {
    const afterDelete = removeScheduleItem(numberedSchedule, '2');

    const result = buildQuickScheduleItem(
      { name: 'Vespers', time: '21:00', duration: 10 },
      afterDelete
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(afterDelete.some((entry) => entry.id === result.item.id)).toBe(false);
  });
});

describe('appendScheduleItem', () => {
  it('adds the prayer without disturbing the ones already there', () => {
    const added = item({ id: 'new', time: '21:00' });

    const next = appendScheduleItem(numberedSchedule, added);

    expect(next.map((entry) => entry.id)).toEqual(['1', '2', '3', 'new']);
    expect(numberedSchedule).toHaveLength(3);
  });
});

describe('replaceScheduleItem', () => {
  it('swaps a locally built prayer for the stored row it became', () => {
    const local = item({ id: 'local-1', time: '21:00' });
    const stored = item({ id: 'row-uuid', time: '21:00' });

    const next = replaceScheduleItem(appendScheduleItem(numberedSchedule, local), 'local-1', stored);

    expect(next.map((entry) => entry.id)).toEqual(['1', '2', '3', 'row-uuid']);
  });

  it('leaves the schedule alone when the prayer is already gone', () => {
    const next = replaceScheduleItem(numberedSchedule, 'missing', item({ id: 'row-uuid' }));

    expect(next.map((entry) => entry.id)).toEqual(['1', '2', '3']);
  });
});

describe('removeScheduleItem', () => {
  it('drops only the prayer asked for', () => {
    expect(removeScheduleItem(numberedSchedule, '2').map((entry) => entry.id)).toEqual(['1', '3']);
  });
});
