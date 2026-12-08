/**
 * The Journey screen needs more than the seven numbers in `stats.weeklyPrayers`,
 * so it reads a window of real sessions. This pins down what that query asks
 * for and the shape it hands back.
 */
const mockBuilder = {
  select: jest.fn(),
  eq: jest.fn(),
  gte: jest.fn(),
  order: jest.fn(),
  limit: jest.fn(),
};
const mockFrom = jest.fn(() => mockBuilder);

// The factory is hoisted above these declarations, so it has to reach for the
// builder when the query runs rather than when the module is mocked.
jest.mock('@/config/supabase', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { getPrayerSessionsSince } from '@/lib/database';

const rows = [
  {
    id: 'newer',
    started_at: '2026-12-06T07:05:00.000Z',
    completed_at: '2026-12-06T07:10:00.000Z',
    duration: 300,
    triggered_by: 'app-token',
    completed: true,
  },
  {
    id: 'older',
    started_at: '2026-12-01T18:00:00.000Z',
    completed_at: null,
    duration: 0,
    triggered_by: null,
    completed: false,
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockBuilder.select.mockReturnValue(mockBuilder);
  mockBuilder.eq.mockReturnValue(mockBuilder);
  mockBuilder.gte.mockReturnValue(mockBuilder);
  mockBuilder.order.mockReturnValue(mockBuilder);
  mockBuilder.limit.mockResolvedValue({ data: rows, error: null });
});

it('asks only for this account’s sessions since the given day', async () => {
  const since = new Date('2026-09-21T00:00:00.000Z');

  await getPrayerSessionsSince('u1', since);

  expect(mockFrom).toHaveBeenCalledWith('prayer_sessions');
  expect(mockBuilder.eq).toHaveBeenCalledWith('user_id', 'u1');
  expect(mockBuilder.gte).toHaveBeenCalledWith('started_at', since.toISOString());
  // Newest first with a cap, so a heavy user loses the oldest history, never
  // the most recent.
  expect(mockBuilder.order).toHaveBeenCalledWith('started_at', { ascending: false });
  expect(mockBuilder.limit).toHaveBeenCalledWith(1000);
});

it('leaves the long text columns on the server', async () => {
  await getPrayerSessionsSince('u1', new Date());

  const columns = mockBuilder.select.mock.calls[0][0] as string;
  expect(columns).toBe('id, started_at, completed_at, duration, triggered_by, completed');
});

it('hands back sessions oldest first, with real dates', async () => {
  const sessions = await getPrayerSessionsSince('u1', new Date());

  expect(sessions.map((entry) => entry.id)).toEqual(['older', 'newer']);
  expect(sessions[1].startedAt).toBeInstanceOf(Date);
  expect(sessions[1].completedAt?.toISOString()).toBe('2026-12-06T07:10:00.000Z');
  expect(sessions[0].completedAt).toBeNull();
  expect(sessions[0].triggeredBy).toBeNull();
});

it('reads an empty history as no sessions rather than throwing', async () => {
  mockBuilder.limit.mockResolvedValue({ data: null, error: null });

  await expect(getPrayerSessionsSince('u1', new Date())).resolves.toEqual([]);
});

it('surfaces a query error instead of pretending there is no history', async () => {
  mockBuilder.limit.mockResolvedValue({ data: null, error: { message: 'nope' } });

  await expect(getPrayerSessionsSince('u1', new Date())).rejects.toEqual({ message: 'nope' });
});
