/**
 * The app holds a prayer's length in seconds; the database column holds whole
 * minutes. lib/database.ts is the only place that converts, so a 50-second
 * prayer is no longer written as "0 minutes" and a read is no longer scaled
 * again by the caller.
 */

const mockRows: { data: unknown; error: unknown } = { data: [], error: null };
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockRpc = jest.fn().mockResolvedValue({ data: null, error: null });

jest.mock('@/config/supabase', () => {
  // One chainable stub: every builder method hands the same object back, and
  // awaiting it resolves whatever the current test put in `mockRows`.
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(mockRows).then(resolve),
  };
  for (const method of ['select', 'eq', 'gte', 'order', 'range', 'single']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.insert = jest.fn((payload: unknown) => {
    mockInsert(payload);
    return builder;
  });
  builder.update = jest.fn((payload: unknown) => {
    mockUpdate(payload);
    return builder;
  });

  return {
    supabase: {
      from: jest.fn(() => builder),
      rpc: (...args: unknown[]) => mockRpc(...args),
    },
  };
});

import {
  createPrayerSession,
  updatePrayerSession,
  getTodaysPrayerSessions,
  getPrayerSessions,
  updateUserStatsAfterPrayer,
} from '@/lib/database';

const startedAt = new Date('2026-01-15T07:00:00.000Z');

beforeEach(() => {
  mockInsert.mockClear();
  mockUpdate.mockClear();
  mockRpc.mockClear();
  mockRows.data = [];
  mockRows.error = null;
});

describe('writing a prayer session', () => {
  it('stores a sub-minute prayer as one minute rather than zero', async () => {
    mockRows.data = { id: 'row-1' };

    await createPrayerSession('u1', {
      startedAt,
      completedAt: new Date(startedAt.getTime() + 50_000),
      duration: 50,
      triggeredBy: null,
      completed: true,
    });

    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ duration: 1 }));
  });

  it('stores whole minutes for a longer prayer', async () => {
    mockRows.data = { id: 'row-1' };

    await createPrayerSession('u1', {
      startedAt,
      completedAt: new Date(startedAt.getTime() + 300_000),
      duration: 300,
      triggeredBy: null,
      completed: true,
    });

    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ duration: 5 }));
  });

  it('converts an updated duration too', async () => {
    mockRows.data = { id: 'row-1' };

    await updatePrayerSession('row-1', { duration: 185 });

    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ duration: 3 }));
  });

  it('leaves an untouched duration alone on update', async () => {
    mockRows.data = { id: 'row-1' };

    await updatePrayerSession('row-1', { completed: true });

    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ duration: undefined }));
  });
});

describe('reading prayer sessions', () => {
  const row = {
    id: 's1',
    started_at: startedAt.toISOString(),
    completed_at: startedAt.toISOString(),
    duration: 5,
    triggered_by: null,
    completed: true,
    mode: 'silent',
    tags: [],
  };

  it("hands today's sessions back in seconds", async () => {
    mockRows.data = [row];

    const sessions = await getTodaysPrayerSessions('u1');

    expect(sessions[0].duration).toBe(300);
  });

  it('hands history back in seconds', async () => {
    mockRows.data = [row];

    const sessions = await getPrayerSessions('u1');

    expect(sessions[0].duration).toBe(300);
  });
});

describe('updating stats after a prayer', () => {
  const statsRow = {
    current_streak: 3,
    longest_streak: 3,
    best_streak: 3,
    total_prayers: 4,
    total_minutes: 9,
    weekly_prayers: [0, 0, 0, 0, 0, 0, 0],
    grace_days_used: [],
    consecutive_grace_days: 0,
  };

  it('sends whole minutes to the stats function, which counts total minutes', async () => {
    mockRows.data = statsRow;

    await updateUserStatsAfterPrayer('u1', 50, startedAt);

    expect(mockRpc).toHaveBeenCalledWith(
      'update_stats_after_prayer',
      expect.objectContaining({ p_duration: 1 })
    );
  });

  it('returns the stats the server recalculated, for a fresh streak', async () => {
    mockRows.data = { ...statsRow, current_streak: 7 };

    const stats = await updateUserStatsAfterPrayer('u1', 300, startedAt);

    expect(stats.currentStreak).toBe(7);
  });
});
