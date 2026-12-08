/**
 * Settings changes survive a restart, roll back when the write fails, and
 * actually switch prayer reminders on and off.
 */
jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserSettings: jest.fn(),
  updateUserSettings: jest.fn(),
  getPrayerSchedule: jest.fn(),
  getOnboardingCompleted: jest.fn(),
  setOnboardingCompleted: jest.fn(),
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn(),
  updateUserStatsAfterPrayer: jest.fn(),
}));
jest.mock('@/services/notificationService', () => ({
  syncPrayerScheduleItems: jest.fn().mockResolvedValue({}),
}));

import { useAppStore } from '@/store/useAppStore';
import * as db from '@/lib/database';
import { syncPrayerScheduleItems } from '@/services/notificationService';

const fresh = useAppStore.getState();
const schedule = [
  { id: '1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
];

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(fresh, true);
  useAppStore.setState({
    settings: { ...fresh.settings, prayerSchedule: schedule },
  });
  (db.updateUserSettings as jest.Mock).mockResolvedValue({});
  (syncPrayerScheduleItems as jest.Mock).mockResolvedValue({});
  // The failure cases below make the store log a real error on purpose; the
  // assertions are on the rollback, not on the log line.
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('persisting a settings change', () => {
  it('applies the change locally straight away', async () => {
    await useAppStore.getState().updateSettings({ dailyGoal: 8 }, 'u1');
    expect(useAppStore.getState().settings.dailyGoal).toBe(8);
  });

  it('writes the change to this account so it survives a restart', async () => {
    await useAppStore.getState().updateSettings({ dailyGoal: 8 }, 'u1');

    expect(db.updateUserSettings).toHaveBeenCalledWith('u1', { dailyGoal: 8 });
  });

  it('rolls the change back and reports failure when the write fails', async () => {
    (db.updateUserSettings as jest.Mock).mockRejectedValue(new Error('offline'));

    await expect(
      useAppStore.getState().updateSettings({ dailyGoal: 8 }, 'u1')
    ).rejects.toThrow('offline');

    expect(useAppStore.getState().settings.dailyGoal).toBe(fresh.settings.dailyGoal);
  });

  it('never sends the prayer schedule to user_settings, which has no column for it', async () => {
    await useAppStore
      .getState()
      .updateSettings({ prayerSchedule: [] }, 'u1');

    expect(db.updateUserSettings).not.toHaveBeenCalled();
    expect(useAppStore.getState().settings.prayerSchedule).toEqual([]);
  });

  it('still updates locally with no signed-in account, as before', async () => {
    await useAppStore.getState().updateSettings({ dailyGoal: 3 });

    expect(useAppStore.getState().settings.dailyGoal).toBe(3);
    expect(db.updateUserSettings).not.toHaveBeenCalled();
  });

  it('clamps consecutive grace days to the monthly allowance', async () => {
    await useAppStore.getState().updateSettings({ maxGraceDays: 1 }, 'u1');

    expect(useAppStore.getState().settings.maxConsecutiveGraceDays).toBe(1);
  });
});

describe('prayer reminders follow the notification setting', () => {
  it('cancels every scheduled reminder when switched off', async () => {
    await useAppStore.getState().updateSettings({ notificationsEnabled: false }, 'u1');

    expect(syncPrayerScheduleItems).toHaveBeenCalledWith([]);
  });

  it('reschedules the prayer schedule when switched back on', async () => {
    useAppStore.setState({
      settings: { ...fresh.settings, prayerSchedule: schedule, notificationsEnabled: false },
    });

    await useAppStore.getState().updateSettings({ notificationsEnabled: true }, 'u1');

    expect(syncPrayerScheduleItems).toHaveBeenCalledWith(schedule);
  });

  it('leaves reminders alone for a change that has nothing to do with them', async () => {
    await useAppStore.getState().updateSettings({ dailyGoal: 4 }, 'u1');

    expect(syncPrayerScheduleItems).not.toHaveBeenCalled();
  });

  it('restores the previous reminders when the write fails', async () => {
    (db.updateUserSettings as jest.Mock).mockRejectedValue(new Error('offline'));

    await expect(
      useAppStore.getState().updateSettings({ notificationsEnabled: false }, 'u1')
    ).rejects.toThrow('offline');

    // Last word goes to the rolled-back state: reminders are on again.
    expect((syncPrayerScheduleItems as jest.Mock).mock.calls.at(-1)?.[0]).toEqual(schedule);
  });
});

describe('loading this account’s settings', () => {
  it('reads the stored settings into the store', async () => {
    (db.getUserSettings as jest.Mock).mockResolvedValue({
      dailyGoal: 9,
      notificationsEnabled: false,
      graceDaysEnabled: false,
    });

    await useAppStore.getState().loadUserSettings('u1');

    const { settings } = useAppStore.getState();
    expect(settings.dailyGoal).toBe(9);
    expect(settings.notificationsEnabled).toBe(false);
    expect(settings.graceDaysEnabled).toBe(false);
  });

  it('keeps the prayer schedule the row does not carry', async () => {
    (db.getUserSettings as jest.Mock).mockResolvedValue({ dailyGoal: 9 });

    await useAppStore.getState().loadUserSettings('u1');

    expect(useAppStore.getState().settings.prayerSchedule).toEqual(schedule);
  });

  it('applies the stored reminder preference on load', async () => {
    (db.getUserSettings as jest.Mock).mockResolvedValue({ notificationsEnabled: false });

    await useAppStore.getState().loadUserSettings('u1');

    expect(syncPrayerScheduleItems).toHaveBeenCalledWith([]);
  });

  it('keeps the defaults when there is no row to read', async () => {
    (db.getUserSettings as jest.Mock).mockRejectedValue(new Error('no rows'));

    await useAppStore.getState().loadUserSettings('u1');

    expect(useAppStore.getState().settings.dailyGoal).toBe(fresh.settings.dailyGoal);
  });
});
