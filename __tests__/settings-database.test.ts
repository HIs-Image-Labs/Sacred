/**
 * The user_settings read and write: a settings change must land even on an
 * account whose row the signup trigger has not created yet, and must never
 * blank the columns it was not asked to change.
 */
const mockSingle = jest.fn();
const mockSelectAfterWrite = jest.fn(() => ({ single: mockSingle }));
const mockUpsert = jest.fn(() => ({ select: mockSelectAfterWrite }));
const mockEq = jest.fn(() => ({ single: mockSingle }));
const mockSelectForRead = jest.fn(() => ({ eq: mockEq }));
const mockFrom = jest.fn(() => ({ upsert: mockUpsert, select: mockSelectForRead }));

jest.mock('@/config/supabase', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { getUserSettings, updateUserSettings } from '@/lib/database';

beforeEach(() => {
  jest.clearAllMocks();
  mockSingle.mockResolvedValue({ data: {}, error: null });
});

describe('writing settings', () => {
  it('writes to user_settings', async () => {
    await updateUserSettings('u1', { dailyGoal: 8 });
    expect(mockFrom).toHaveBeenCalledWith('user_settings');
  });

  it('sends only the fields being changed, not nulls for the rest', async () => {
    await updateUserSettings('u1', { dailyGoal: 8 });

    expect(mockUpsert.mock.calls[0][0]).toEqual({ user_id: 'u1', daily_goal: 8 });
  });

  it('maps every settings field to its column', async () => {
    await updateUserSettings('u1', {
      pauseDuration: 120,
      dailyGoal: 8,
      frequency: 'every',
      prayerStyle: 'silent',
      notificationsEnabled: false,
      graceDaysEnabled: false,
      maxGraceDays: 3,
      maxConsecutiveGraceDays: 2,
    });

    expect(mockUpsert.mock.calls[0][0]).toEqual({
      user_id: 'u1',
      pause_duration: 120,
      daily_goal: 8,
      frequency: 'every',
      prayer_style: 'silent',
      notifications_enabled: false,
      grace_days_enabled: false,
      max_grace_days: 3,
      max_consecutive_grace_days: 2,
    });
  });

  it('creates the row when the signup trigger has not made one yet', async () => {
    await updateUserSettings('u1', { dailyGoal: 8 });

    // An UPDATE would match no rows and fail on an account whose row is
    // missing, which reads to the user as "could not save".
    expect(mockUpsert).toHaveBeenCalledWith(expect.anything(), { onConflict: 'user_id' });
  });

  it('reports a failed write rather than reporting success', async () => {
    mockSingle.mockResolvedValue({ data: null, error: new Error('denied') });

    await expect(updateUserSettings('u1', { dailyGoal: 8 })).rejects.toBeTruthy();
  });
});

describe('reading settings', () => {
  it('maps the stored columns back to the settings the app uses', async () => {
    mockSingle.mockResolvedValue({
      data: {
        pause_duration: 120,
        daily_goal: 8,
        frequency: 'every',
        prayer_style: 'silent',
        notifications_enabled: false,
        grace_days_enabled: false,
        max_grace_days: 3,
        max_consecutive_grace_days: 2,
      },
      error: null,
    });

    const settings = await getUserSettings('u1');

    expect(settings).toMatchObject({
      pauseDuration: 120,
      dailyGoal: 8,
      frequency: 'every',
      prayerStyle: 'silent',
      notificationsEnabled: false,
      graceDaysEnabled: false,
      maxGraceDays: 3,
      maxConsecutiveGraceDays: 2,
    });
  });
});
