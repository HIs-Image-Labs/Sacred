/** Home and Journey show this account's data, and nothing invented. */
jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn().mockResolvedValue({}),
  updateUserStatsAfterPrayer: jest.fn().mockResolvedValue({}),
  getPrayerSchedule: jest.fn(),
  getUserSettings: jest.fn(),
}));
// Loading an account's settings resyncs prayer reminders; the real scheduler
// pulls in expo-notifications' device-token registration on import.
jest.mock('@/services/notificationService', () => ({
  syncPrayerScheduleItems: jest.fn().mockResolvedValue({}),
}));

import { useAppStore } from '@/store/useAppStore';
import * as db from '@/lib/database';

const fresh = useAppStore.getState();
const stats = {
  currentStreak: 2, longestStreak: 3, bestStreak: 3, totalPrayers: 4, totalMinutes: 9,
  // The database counts from Sunday.
  weeklyPrayers: [7, 1, 2, 3, 4, 5, 6], graceDaysUsed: [], consecutiveGraceDays: 0,
};

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(fresh, true);
  (db.getUserStats as jest.Mock).mockResolvedValue(stats);
  (db.getTodaysPrayerSessions as jest.Mock).mockResolvedValue([
    // lib/database hands durations back in seconds: it converts the stored
    // minutes once, on the way out.
    { id: 's1', startedAt: new Date(), completedAt: new Date(), duration: 300, triggeredBy: 'Morning Prayer', completed: true },
  ]);
});

it('starts empty for a new account', () => {
  expect(fresh.stats).toMatchObject({
    currentStreak: 0, longestStreak: 0, bestStreak: 0, totalPrayers: 0, totalMinutes: 0,
    weeklyPrayers: [0, 0, 0, 0, 0, 0, 0],
  });
  expect(fresh.todaysPrayers).toEqual([]);
  expect(fresh.settings.prayerSchedule).toEqual([]);
  expect(JSON.stringify(fresh)).not.toMatch(/instagram|tiktok|reddit/i);
});

it("loads the account's stats and today's prayers", async () => {
  await useAppStore.getState().loadUserData('u1');

  const state = useAppStore.getState();
  expect(state.stats.totalPrayers).toBe(4);
  // Monday first, as the Journey chart draws it.
  expect(state.stats.weeklyPrayers).toEqual([1, 2, 3, 4, 5, 6, 7]);
  // Seconds, unchanged — the store no longer scales what the database layer
  // already converted.
  expect(state.todaysPrayers[0].duration).toBe(300);
});

it('forgets everything about the account on reset', async () => {
  await useAppStore.getState().loadUserData('u1');
  useAppStore.setState({
    scheduleLoadedFor: 'u1',
    settings: { ...fresh.settings, prayerSchedule: [{ id: 'a', name: 'A', time: '07:00', duration: 5, enabled: true }] },
  });

  useAppStore.getState().resetUserData();

  const state = useAppStore.getState();
  expect(state.stats.totalPrayers).toBe(0);
  expect(state.todaysPrayers).toEqual([]);
  expect(state.settings.prayerSchedule).toEqual([]);
  expect(state.scheduleLoadedFor).toBeNull();
});

it('saves a "Pray Now" prayer to the account', async () => {
  useAppStore.getState().startPrayer();
  await useAppStore.getState().completePrayer('u1');

  expect(db.createPrayerSession).toHaveBeenCalledWith('u1', expect.objectContaining({ completed: true, duration: 0 }));
  expect(db.updateUserStatsAfterPrayer).toHaveBeenCalledWith('u1', 0, expect.any(Date));
});
