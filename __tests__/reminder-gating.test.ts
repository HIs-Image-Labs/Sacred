/**
 * Prayer reminders are registered only while the user wants them.
 *
 * notificationsEnabled is a preference about reminders, not about the prayer
 * schedule: the schedule still blocks apps and still drives Home when
 * reminders are off. lib/settings' notificationScheduleFor is where that
 * distinction lives, and the store already goes through it - but the root
 * layout re-registers reminders on every prayerSchedule change, so a call site
 * there that passes the raw schedule hands the preference back to whoever last
 * edited the schedule. Adding a prayer time from Home changes the schedule, so
 * that path is now one tap away.
 */
import fs from 'fs';
import path from 'path';
import { notificationScheduleFor } from '@/lib/settings';

const ROOT = path.join(__dirname, '..');

/** Every `syncPrayerScheduleItems(...)` call in a file, imports excluded. */
function schedulerCalls(source: string): string[] {
  return source.match(/syncPrayerScheduleItems\([^)]*\)/g) ?? [];
}

describe('notificationScheduleFor', () => {
  it('registers nothing while the user has reminders switched off', () => {
    expect(
      notificationScheduleFor({
        notificationsEnabled: false,
        prayerSchedule: [
          { id: '1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
        ],
      })
    ).toEqual([]);
  });
});

describe('the root layout', () => {
  it('asks notificationScheduleFor what to register, never the raw schedule', () => {
    const calls = schedulerCalls(fs.readFileSync(path.join(ROOT, 'app', '_layout.tsx'), 'utf8'));

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call).toMatch(/notificationScheduleFor/);
    }
  });
});

describe('the app store', () => {
  it('asks notificationScheduleFor what to register too', () => {
    const calls = schedulerCalls(
      fs.readFileSync(path.join(ROOT, 'store', 'useAppStore.ts'), 'utf8')
    );

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call).toMatch(/notificationScheduleFor/);
    }
  });
});
