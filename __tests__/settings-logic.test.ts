/**
 * Pure helpers behind the Settings screen: option lists, labels, the
 * notification gate, and the shaping of what gets persisted or hydrated.
 */
import {
  DAILY_GOAL_OPTIONS,
  MAX_GRACE_DAYS_OPTIONS,
  MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS,
  formatDailyGoal,
  formatDayCount,
  formatPrayerCount,
  appStoreListingUrl,
  appStoreReviewUrl,
  buildShareMessage,
  formatVersionLabel,
  notificationScheduleFor,
  persistableSettings,
  mergeLoadedSettings,
  withGraceDayLimits,
  resolveRateAction,
} from '@/lib/settings';
import { UserSettings } from '@/types';

const baseSettings: UserSettings = {
  pauseDuration: 120,
  dailyGoal: 5,
  frequency: 'few',
  prayerStyle: 'scripture',
  notificationsEnabled: true,
  graceDaysEnabled: true,
  maxGraceDays: 2,
  maxConsecutiveGraceDays: 1,
  prayerSchedule: [
    { id: '1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
  ],
};

describe('option lists', () => {
  it('offers only whole, positive daily goals', () => {
    expect(DAILY_GOAL_OPTIONS.length).toBeGreaterThan(1);
    expect(DAILY_GOAL_OPTIONS.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
  });

  it('never offers more consecutive grace days than grace days', () => {
    expect(Math.max(...MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS)).toBeLessThanOrEqual(
      Math.max(...MAX_GRACE_DAYS_OPTIONS)
    );
  });
});

describe('labels', () => {
  it('counts a single prayer in the singular', () => {
    expect(formatDailyGoal(1)).toBe('1 time');
    expect(formatDailyGoal(5)).toBe('5 times');
  });

  it('counts a single day in the singular', () => {
    expect(formatDayCount(1)).toBe('1 day');
    expect(formatDayCount(3)).toBe('3 days');
  });

  it('counts a single scheduled prayer in the singular', () => {
    expect(formatPrayerCount(1)).toBe('1 prayer');
    expect(formatPrayerCount(0)).toBe('0 prayers');
    expect(formatPrayerCount(5)).toBe('5 prayers');
  });
});

describe('App Store links', () => {
  it('has no App Store link until the numeric app id is filled in', () => {
    expect(appStoreListingUrl('')).toBeNull();
    expect(appStoreReviewUrl('')).toBeNull();
  });

  it('builds App Store links from the numeric app id', () => {
    expect(appStoreListingUrl('123456789')).toBe('https://apps.apple.com/app/id123456789');
    expect(appStoreReviewUrl('123456789')).toBe(
      'https://apps.apple.com/app/id123456789?action=write-review'
    );
  });
});

describe('what the Rate the App row does', () => {
  /**
   * The system prompt is the only thing Apple actually wants an app to use,
   * and it does not need the numeric app id. An unfilled id must therefore
   * never cost the user the prompt.
   */
  it('asks for the system review prompt even with no App Store id yet', () => {
    expect(resolveRateAction({ promptAvailable: true, appStoreId: '' })).toEqual({
      kind: 'prompt',
    });
  });

  it('falls back to the review composer on the listing when the prompt cannot show', () => {
    expect(resolveRateAction({ promptAvailable: false, appStoreId: '123456789' })).toEqual({
      kind: 'listing',
      url: 'https://apps.apple.com/app/id123456789?action=write-review',
    });
  });

  /**
   * No prompt and no listing leaves nothing to rate, so the row offers the one
   * thing that still works rather than an apology.
   */
  it('offers to share Sacred when there is neither a prompt nor a listing', () => {
    expect(resolveRateAction({ promptAvailable: false, appStoreId: '' })).toEqual({
      kind: 'share',
    });
  });

  it('ignores an app id that is not the numeric one Apple issues', () => {
    expect(
      resolveRateAction({ promptAvailable: false, appStoreId: 'com.eidos.sacred-mobile-app' })
    ).toEqual({ kind: 'share' });
  });
});

describe('share sheet payload', () => {
  it('includes the store link when there is one', () => {
    const payload = buildShareMessage('https://apps.apple.com/app/id123456789');
    expect(payload.url).toBe('https://apps.apple.com/app/id123456789');
    expect(payload.message).toContain('Sacred');
  });

  it('shares a message with no broken link when the app is not listed yet', () => {
    const payload = buildShareMessage(null);
    expect(payload.url).toBeUndefined();
    expect(payload.message).toContain('Sacred');
    expect(payload.message).not.toContain('http');
  });
});

describe('version label', () => {
  it('reads the real version', () => {
    expect(formatVersionLabel('2.3.1')).toBe('Version 2.3.1');
  });

  it('shows nothing rather than a made-up version', () => {
    expect(formatVersionLabel(undefined)).toBeNull();
    expect(formatVersionLabel('')).toBeNull();
  });
});

describe('notification gate', () => {
  it('schedules the whole prayer schedule when reminders are on', () => {
    expect(notificationScheduleFor(baseSettings)).toEqual(baseSettings.prayerSchedule);
  });

  it('schedules nothing at all when reminders are off', () => {
    expect(
      notificationScheduleFor({ ...baseSettings, notificationsEnabled: false })
    ).toEqual([]);
  });
});

describe('persistable patch', () => {
  it('drops prayerSchedule, which lives in its own table', () => {
    expect(persistableSettings({ dailyGoal: 3, prayerSchedule: [] })).toEqual({ dailyGoal: 3 });
  });

  it('is null when the change touches nothing user_settings stores', () => {
    expect(persistableSettings({ prayerSchedule: [] })).toBeNull();
    expect(persistableSettings({})).toBeNull();
  });
});

describe('hydrating stored settings', () => {
  it('keeps the loaded values', () => {
    const merged = mergeLoadedSettings(baseSettings, {
      dailyGoal: 9,
      notificationsEnabled: false,
    });

    expect(merged.dailyGoal).toBe(9);
    expect(merged.notificationsEnabled).toBe(false);
  });

  it('keeps the already-loaded prayer schedule, which this row does not carry', () => {
    const merged = mergeLoadedSettings(baseSettings, { dailyGoal: 9 });
    expect(merged.prayerSchedule).toEqual(baseSettings.prayerSchedule);
  });

  it('ignores columns the row left null rather than wiping the defaults', () => {
    const merged = mergeLoadedSettings(baseSettings, {
      dailyGoal: null as unknown as number,
      maxGraceDays: undefined,
    });

    expect(merged.dailyGoal).toBe(baseSettings.dailyGoal);
    expect(merged.maxGraceDays).toBe(baseSettings.maxGraceDays);
  });

  it('survives a missing row', () => {
    expect(mergeLoadedSettings(baseSettings, null)).toEqual(baseSettings);
  });
});

describe('grace day limits', () => {
  it('never allows more consecutive grace days than grace days', () => {
    const limited = withGraceDayLimits({
      ...baseSettings,
      maxGraceDays: 2,
      maxConsecutiveGraceDays: 5,
    });

    expect(limited.maxConsecutiveGraceDays).toBe(2);
  });

  it('leaves a consistent pair alone', () => {
    expect(withGraceDayLimits(baseSettings)).toEqual(baseSettings);
  });

  it('keeps at least one consecutive grace day while grace days are on', () => {
    const limited = withGraceDayLimits({
      ...baseSettings,
      maxGraceDays: 0,
      maxConsecutiveGraceDays: 0,
    });

    expect(limited.maxConsecutiveGraceDays).toBeGreaterThanOrEqual(1);
  });
});
