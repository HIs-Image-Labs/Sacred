/**
 * The onboarding frequency step used to be theatre: it stored
 * settings.frequency, which nothing read, and every account was handed the
 * same hardcoded four-prayer default. These pin down the pure function that
 * turns the user's answer into the schedule they actually get.
 */
import { parseScheduleTime } from '@/lib/home';
import {
  buildScheduleForFrequency,
  shouldSeedSchedule,
} from '@/lib/onboarding';
import { PrayerScheduleItem } from '@/types';

const FREQUENCIES = ['once', 'few', 'every'] as const;

function minutes(item: PrayerScheduleItem): number {
  const parsed = parseScheduleTime(item.time);
  if (parsed === null) {
    throw new Error(`unparseable schedule time: ${JSON.stringify(item.time)}`);
  }
  return parsed;
}

describe('buildScheduleForFrequency', () => {
  it('gives "once daily" a single prayer', () => {
    const schedule = buildScheduleForFrequency('once');

    expect(schedule).toHaveLength(1);
    expect(schedule[0].time).toBe('07:00');
    expect(schedule[0].duration).toBe(10);
    expect(schedule[0].name).toBe('Morning Prayer');
  });

  it('gives "a few times" three pauses across the day', () => {
    const schedule = buildScheduleForFrequency('few');

    expect(schedule.map((item) => item.time)).toEqual(['07:00', '12:30', '21:00']);
    expect(schedule.map((item) => item.duration)).toEqual([5, 5, 5]);
  });

  it('gives "every time" the densest rhythm, in shorter pauses', () => {
    const schedule = buildScheduleForFrequency('every');

    expect(schedule.map((item) => item.time)).toEqual([
      '07:00',
      '10:00',
      '13:00',
      '16:00',
      '19:00',
      '21:30',
    ]);
    expect(schedule.every((item) => item.duration === 3)).toBe(true);
  });

  it('asks for more of the day as the chosen frequency rises', () => {
    // The three answers must be meaningfully different, or the step is still
    // theatre: picking "every time" has to cost more of the day than "once".
    const total = (frequency: (typeof FREQUENCIES)[number]) =>
      buildScheduleForFrequency(frequency).reduce((sum, item) => sum + item.duration, 0);

    expect(buildScheduleForFrequency('once').length)
      .toBeLessThan(buildScheduleForFrequency('few').length);
    expect(buildScheduleForFrequency('few').length)
      .toBeLessThan(buildScheduleForFrequency('every').length);
    expect(total('once')).toBeLessThan(total('few'));
    expect(total('few')).toBeLessThan(total('every'));
  });

  it.each(FREQUENCIES)('produces valid "HH:mm" times for %s', (frequency) => {
    for (const item of buildScheduleForFrequency(frequency)) {
      expect(item.time).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
      expect(parseScheduleTime(item.time)).not.toBeNull();
    }
  });

  it.each(FREQUENCIES)('orders %s chronologically with no two at once', (frequency) => {
    const times = buildScheduleForFrequency(frequency).map(minutes);

    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBe(times.length);
  });

  it.each(FREQUENCIES)('keeps %s inside waking hours', (frequency) => {
    // A pause nobody is awake for is a missed prayer by construction, and the
    // iOS shield would fire while the phone is face down on a nightstand.
    for (const item of buildScheduleForFrequency(frequency)) {
      expect(minutes(item)).toBeGreaterThanOrEqual(6 * 60);
      expect(minutes(item)).toBeLessThanOrEqual(22 * 60);
    }
  });

  it.each(FREQUENCIES)('gives every %s prayer a sane duration', (frequency) => {
    for (const item of buildScheduleForFrequency(frequency)) {
      expect(Number.isInteger(item.duration)).toBe(true);
      expect(item.duration).toBeGreaterThanOrEqual(1);
      expect(item.duration).toBeLessThanOrEqual(15);
    }
  });

  it.each(FREQUENCIES)('names and enables every %s prayer', (frequency) => {
    const schedule = buildScheduleForFrequency(frequency);

    expect(schedule.length).toBeGreaterThan(0);
    for (const item of schedule) {
      expect(item.name.trim()).not.toBe('');
      expect(item.enabled).toBe(true);
    }
    expect(new Set(schedule.map((item) => item.name)).size).toBe(schedule.length);
  });

  it.each(FREQUENCIES)('gives every %s prayer a distinct id', (frequency) => {
    const ids = buildScheduleForFrequency(frequency).map((item) => item.id);

    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('namespaces ids when the caller asks it to', () => {
    const schedule = buildScheduleForFrequency('few', { idPrefix: 'seed-42' });

    expect(schedule.every((item) => item.id.startsWith('seed-42'))).toBe(true);
    expect(new Set(schedule.map((item) => item.id)).size).toBe(schedule.length);
  });

  it('falls back to the middle option for an unrecognised answer', () => {
    // settings.frequency comes back from the server as free-form text, so a
    // stale or corrupt value must still yield a usable schedule.
    const fallback = buildScheduleForFrequency('weekly' as 'few');

    expect(fallback).toEqual(buildScheduleForFrequency('few'));
  });

  it('hands back a fresh array each call', () => {
    // Callers write these straight to the database and into the store; a
    // shared array would let one account's edits leak into the next.
    const first = buildScheduleForFrequency('few');
    first[0].time = '03:00';
    first.pop();

    expect(buildScheduleForFrequency('few')[0].time).toBe('07:00');
    expect(buildScheduleForFrequency('few')).toHaveLength(3);
  });
});

describe('shouldSeedSchedule', () => {
  it('seeds an account that has no prayer times yet', () => {
    expect(shouldSeedSchedule([])).toBe(true);
  });

  it('never overwrites a schedule the account already has', () => {
    // Onboarding is re-entered whenever the completion flag cannot be read,
    // so a returning user can land back on this step with real, hand-edited
    // times. Replacing them would silently destroy their setup.
    const existing: PrayerScheduleItem[] = [
      { id: 'a', name: 'Fajr', time: '05:10', duration: 7, enabled: true },
    ];

    expect(shouldSeedSchedule(existing)).toBe(false);
  });

  it('treats a schedule it could not read as "leave it alone"', () => {
    expect(shouldSeedSchedule(undefined)).toBe(false);
    expect(shouldSeedSchedule(null)).toBe(false);
  });

  it('counts a disabled prayer as an existing schedule', () => {
    // Switching a prayer off is a deliberate choice; it is not an empty slate.
    const existing: PrayerScheduleItem[] = [
      { id: 'a', name: 'Evening Prayer', time: '21:00', duration: 5, enabled: false },
    ];

    expect(shouldSeedSchedule(existing)).toBe(false);
  });
});
