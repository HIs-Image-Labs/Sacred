/**
 * The one prayer session screen, at /(modals)/active-prayer.
 *
 * It is reached two ways and must work for both:
 *   - the lock screen fires for a scheduled prayer (app blocking is live, so
 *     completing it is what unblocks the user's apps)
 *   - the user chooses to pray from Home, via the intercept screen
 *
 * The first path is the core mechanic: prayer completion → apps unblock. If
 * these tests break, that mechanic is broken.
 */

import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';

// --- Mocks ---

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('@/services/prayerInterruption', () => ({
  removeAppShield: jest.fn().mockResolvedValue(true),
}));

jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));

jest.mock('@/lib/database', () => ({
  createPrayerSession: jest.fn().mockResolvedValue({ id: 'session-1' }),
  updateUserStatsAfterPrayer: jest.fn().mockResolvedValue(undefined),
  getUserPrayerById: jest.fn().mockResolvedValue(null),
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  getPrayerSchedule: jest.fn(),
}));

// Minutes the scheduled prayer requires. 0 means no scheduled prayer at all.
let mockDuration = 0;
let mockScheduleId: string | null = 'schedule-1';
let mockPrayerId: string | null = null;
const mockHideLockScreen = jest.fn();

jest.mock('@/store/usePrayerStore', () => ({
  usePrayerStore: () => ({
    hideLockScreen: mockHideLockScreen,
    currentScheduleName: mockScheduleId ? 'Morning Prayer' : null,
    currentScheduleId: mockScheduleId,
    currentPrayerId: mockPrayerId,
    currentDuration: mockDuration,
  }),
}));

jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: jest.fn() }),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn(),
}));

// --- Tests ---

import ActivePrayerScreen from '@/app/(modals)/active-prayer';
import { removeAppShield } from '@/services/prayerInterruption';
import { createPrayerSession, updateUserStatsAfterPrayer, getUserPrayerById } from '@/lib/database';
import { useAuthStore } from '@/store/useAuthStore';
import { useAppStore } from '@/store/useAppStore';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { MINIMUM_PRAYER_SECONDS } from '@/lib/prayerSession';

const mockUseAuthStore = useAuthStore as jest.Mock;
const freshAppState = useAppStore.getState();

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(freshAppState, true);
  mockUseAuthStore.mockReturnValue({ user: { id: 'user-123' } });
  (getUserPrayerById as jest.Mock).mockResolvedValue(null);
  mockDuration = 0;
  mockScheduleId = 'schedule-1';
  mockPrayerId = null;
});

describe('keeping the screen awake', () => {
  it('holds the screen awake for the prayer and releases it on the way out', () => {
    const screen = render(<ActivePrayerScreen />);

    expect(activateKeepAwakeAsync).toHaveBeenCalled();
    expect(deactivateKeepAwake).not.toHaveBeenCalled();

    screen.unmount();

    expect(deactivateKeepAwake).toHaveBeenCalled();
  });
});

describe('pray to unlock', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockDuration = 2;
  });
  afterEach(() => jest.useRealTimers());

  it('keeps apps blocked until the prayer has run its set length', () => {
    const { getByText } = render(<ActivePrayerScreen />);

    act(() => jest.advanceTimersByTime(60_000));
    fireEvent.press(getByText('Keep praying · 1:00'));

    expect(createPrayerSession).not.toHaveBeenCalled();
    expect(removeAppShield).not.toHaveBeenCalled();
  });

  it('unlocks once the set length has passed', async () => {
    const { getByText } = render(<ActivePrayerScreen />);

    act(() => jest.advanceTimersByTime(120_000));
    fireEvent.press(getByText('Amen'));

    await waitFor(() => expect(removeAppShield).toHaveBeenCalledWith('schedule-1'));
  });

  it('counts up from the start of the prayer', () => {
    const { getByText } = render(<ActivePrayerScreen />);

    act(() => jest.advanceTimersByTime(75_000));

    expect(getByText('1:15')).toBeTruthy();
  });
});

describe('completing a scheduled prayer', () => {
  it('saves the session and unblocks the apps', async () => {
    const { getByText } = render(<ActivePrayerScreen />);

    fireEvent.press(getByText('Amen'));

    await waitFor(() => {
      expect(createPrayerSession).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({ completed: true, triggeredBy: 'Morning Prayer' })
      );
      expect(updateUserStatsAfterPrayer).toHaveBeenCalledWith(
        'user-123',
        expect.any(Number),
        expect.any(Date)
      );
      expect(removeAppShield).toHaveBeenCalledWith('schedule-1');
    });
  });

  it('saves the length in seconds, so a sub-minute prayer is not lost', async () => {
    jest.useFakeTimers();
    const { getByText } = render(<ActivePrayerScreen />);

    act(() => jest.advanceTimersByTime(50_000));
    fireEvent.press(getByText('Amen'));

    await waitFor(() =>
      expect(createPrayerSession).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({ duration: 50 })
      )
    );
    jest.useRealTimers();
  });

  it('moves on to the celebration screen', async () => {
    const { getByText } = render(<ActivePrayerScreen />);

    fireEvent.press(getByText('Amen'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(modals)/prayer-complete'));
  });

  it('records which mode the user prayed in', async () => {
    const { getByText } = render(<ActivePrayerScreen />);

    fireEvent.press(getByText('Journal'));
    fireEvent.press(getByText('Amen'));

    await waitFor(() =>
      expect(createPrayerSession).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({ mode: 'written' })
      )
    );
  });

  it('shows error UI and still unblocks if Supabase save throws', async () => {
    (createPrayerSession as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const { getByText } = render(<ActivePrayerScreen />);
    fireEvent.press(getByText('Amen'));

    await waitFor(() => {
      expect(getByText('Could not save session')).toBeTruthy();
      expect(removeAppShield).toHaveBeenCalledWith('schedule-1');
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows error UI and does NOT unblock if the user is unauthenticated', async () => {
    mockUseAuthStore.mockReturnValue({ user: null });

    const { getByText } = render(<ActivePrayerScreen />);
    fireEvent.press(getByText('Amen'));

    await waitFor(() => expect(getByText('Could not save session')).toBeTruthy());

    // Shield stays on when unauthenticated — the time fallback handles cleanup.
    expect(removeAppShield).not.toHaveBeenCalled();
    expect(createPrayerSession).not.toHaveBeenCalled();
  });
});

describe('prayer modes', () => {
  it('offers all three modes', () => {
    const { getByText } = render(<ActivePrayerScreen />);

    expect(getByText('Silent')).toBeTruthy();
    expect(getByText('Scripture')).toBeTruthy();
    expect(getByText('Journal')).toBeTruthy();
  });

  it('loads the prayer the schedule selected and opens on it', async () => {
    mockPrayerId = 'prayer-7';
    (getUserPrayerById as jest.Mock).mockResolvedValue({
      id: 'prayer-7',
      title: 'A Prayer for Patience',
      fullText: 'Teach me to wait on you.',
    });

    const { getByText } = render(<ActivePrayerScreen />);

    await waitFor(() => {
      expect(getUserPrayerById).toHaveBeenCalledWith('prayer-7');
      expect(getByText('A Prayer for Patience')).toBeTruthy();
      expect(getByText('Teach me to wait on you.')).toBeTruthy();
    });
  });

  it('does not look up a prayer when the schedule selected none', () => {
    render(<ActivePrayerScreen />);

    expect(getUserPrayerById).not.toHaveBeenCalled();
  });
});

describe('a prayer the user chose, with no schedule behind it', () => {
  beforeEach(() => {
    mockScheduleId = null;
    mockDuration = 5;
  });

  it('waits out the shortest prayer that counts before offering Amen', () => {
    jest.useFakeTimers();
    const { getByText, queryByText } = render(<ActivePrayerScreen />);

    expect(queryByText('Amen')).toBeNull();
    expect(getByText(`Keep praying · 0:${MINIMUM_PRAYER_SECONDS}`)).toBeTruthy();

    act(() => jest.advanceTimersByTime(MINIMUM_PRAYER_SECONDS * 1000));

    expect(getByText('Amen')).toBeTruthy();
    jest.useRealTimers();
  });

  it('has no shield to lift', async () => {
    jest.useFakeTimers();
    const { getByText } = render(<ActivePrayerScreen />);
    act(() => jest.advanceTimersByTime(MINIMUM_PRAYER_SECONDS * 1000));
    jest.useRealTimers();

    fireEvent.press(getByText('Amen'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(removeAppShield).not.toHaveBeenCalled();
  });

  it('carries on the prayer the store already started, rather than restarting it', () => {
    jest.useFakeTimers();
    useAppStore.setState({
      currentPrayer: {
        id: 'p1',
        startedAt: new Date(Date.now() - 90_000),
        completedAt: null,
        duration: 0,
        triggeredBy: null,
        completed: false,
      },
    });

    const { getByText } = render(<ActivePrayerScreen />);

    expect(getByText('1:30')).toBeTruthy();
    jest.useRealTimers();
  });
});

describe('extending a prayer', () => {
  it('pushes the target back instead of doing nothing', () => {
    mockDuration = 5;
    const { getByText } = render(<ActivePrayerScreen />);

    expect(getByText('of 5:00')).toBeTruthy();

    fireEvent.press(getByText('Extend prayer'));

    expect(getByText('of 10:00')).toBeTruthy();
  });
});

describe('leaving without praying', () => {
  it('takes the lock screen down and goes back, leaving the shield on', () => {
    const { getByLabelText } = render(<ActivePrayerScreen />);

    fireEvent.press(getByLabelText('Leave prayer'));

    expect(mockBack).toHaveBeenCalled();
    expect(removeAppShield).not.toHaveBeenCalled();
  });
});
