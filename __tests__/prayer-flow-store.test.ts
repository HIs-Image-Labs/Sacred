/** The store side of completing a prayer: units, fresh stats, and clean-up. */
jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn().mockResolvedValue({}),
  updateUserStatsAfterPrayer: jest.fn(),
  getPrayerSchedule: jest.fn(),
}));

import { useAppStore } from '@/store/useAppStore';
import * as db from '@/lib/database';

const fresh = useAppStore.getState();

const serverStats = {
  currentStreak: 7,
  longestStreak: 9,
  bestStreak: 9,
  totalPrayers: 21,
  totalMinutes: 104,
  // The database counts the week from Sunday.
  weeklyPrayers: [7, 1, 2, 3, 4, 5, 6],
  graceDaysUsed: [],
  consecutiveGraceDays: 0,
};

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(fresh, true);
  (db.createPrayerSession as jest.Mock).mockResolvedValue({ id: 'row-1' });
  (db.updateUserStatsAfterPrayer as jest.Mock).mockResolvedValue(serverStats);
});

describe('completePrayer', () => {
  it('saves the prayer in seconds, not floored minutes', async () => {
    const startedAt = new Date(Date.now() - 50_000);

    await useAppStore.getState().completePrayer('u1', { startedAt, durationSeconds: 50 });

    expect(db.createPrayerSession).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ duration: 50, completed: true })
    );
    expect(db.updateUserStatsAfterPrayer).toHaveBeenCalledWith('u1', 50, expect.any(Date));
    expect(useAppStore.getState().todaysPrayers[0].duration).toBe(50);
  });

  it('records the mode and trigger the screen was praying in', async () => {
    await useAppStore.getState().completePrayer('u1', {
      startedAt: new Date(),
      durationSeconds: 300,
      mode: 'scripture',
      triggeredBy: 'Morning Prayer',
      tags: [],
    });

    expect(db.createPrayerSession).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ mode: 'scripture', triggeredBy: 'Morning Prayer' })
    );
  });

  it("shows the streak that counts the prayer just finished, not yesterday's", async () => {
    useAppStore.setState({ stats: { ...fresh.stats, currentStreak: 6 } });

    await useAppStore.getState().completePrayer('u1', {
      startedAt: new Date(),
      durationSeconds: 300,
    });

    const stats = useAppStore.getState().stats;
    expect(stats.currentStreak).toBe(7);
    expect(stats.totalPrayers).toBe(21);
    // Monday first, as the charts draw it.
    expect(stats.weeklyPrayers).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('reports success so the screen can route on to the celebration', async () => {
    const saved = await useAppStore
      .getState()
      .completePrayer('u1', { startedAt: new Date(), durationSeconds: 300 });

    expect(saved).toBe(true);
  });

  it('reports failure but still keeps the prayer locally when Supabase throws', async () => {
    (db.createPrayerSession as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const saved = await useAppStore
      .getState()
      .completePrayer('u1', { startedAt: new Date(), durationSeconds: 300 });

    expect(saved).toBe(false);
    expect(useAppStore.getState().todaysPrayers).toHaveLength(1);
    expect(useAppStore.getState().currentPrayer).toBeNull();
  });

  it('completes a prayer the store never started, as a scheduled prayer does', async () => {
    const startedAt = new Date(Date.now() - 120_000);

    const saved = await useAppStore
      .getState()
      .completePrayer('u1', { startedAt, durationSeconds: 120 });

    expect(saved).toBe(true);
    expect(useAppStore.getState().todaysPrayers[0].startedAt).toBe(startedAt);
  });

  it('completes the prayer the store is already holding', async () => {
    useAppStore.getState().startPrayer('Morning Prayer');
    const startedAt = useAppStore.getState().currentPrayer!.startedAt;

    await useAppStore.getState().completePrayer('u1');

    expect(useAppStore.getState().currentPrayer).toBeNull();
    expect(useAppStore.getState().todaysPrayers[0].startedAt).toBe(startedAt);
  });

  it('has nothing to complete when no prayer was started', async () => {
    const saved = await useAppStore.getState().completePrayer('u1');

    expect(saved).toBe(false);
    expect(db.createPrayerSession).not.toHaveBeenCalled();
  });
});

describe('loadUserData', () => {
  it('keeps the seconds lib/database already hands back, without scaling again', async () => {
    (db.getUserStats as jest.Mock).mockResolvedValue(serverStats);
    (db.getTodaysPrayerSessions as jest.Mock).mockResolvedValue([
      {
        id: 's1',
        startedAt: new Date(),
        completedAt: new Date(),
        duration: 300,
        triggeredBy: null,
        completed: true,
      },
    ]);

    await useAppStore.getState().loadUserData('u1');

    expect(useAppStore.getState().todaysPrayers[0].duration).toBe(300);
  });
});

describe('backing out of the prayer flow', () => {
  it('drops a prayer the user abandoned, so Home stops offering to resume it', async () => {
    useAppStore.getState().startPrayer('Morning Prayer');

    useAppStore.getState().dismissIntercept();

    expect(useAppStore.getState().currentPrayer).toBeNull();
  });
});

describe('the intercepted app that iOS can never name', () => {
  it('holds no blocked-app state, because nothing could ever set it', () => {
    const state = useAppStore.getState() as unknown as Record<string, unknown>;

    expect(state).not.toHaveProperty('interceptedApp');
    expect(state).not.toHaveProperty('triggerIntercept');
  });
});
