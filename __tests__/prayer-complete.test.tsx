/**
 * The celebration screen. It is the one moment the app tells the user what
 * their prayer life looks like, so every number on it has to be real.
 */
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();

jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn(),
  updateUserStatsAfterPrayer: jest.fn(),
  getPrayerSchedule: jest.fn(),
}));

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ replace: mockReplace, back: jest.fn(), push: jest.fn() }),
    useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// The real auth store reaches for the Google Sign-In native module.
let mockUser: { id: string } | null = null;
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector?: (state: unknown) => unknown) => {
    const state = { user: mockUser };
    return selector ? selector(state) : state;
  },
}));

import PrayerCompleteScreen from '@/app/(modals)/prayer-complete';
import { useAppStore } from '@/store/useAppStore';
import * as db from '@/lib/database';
import { PrayerSession } from '@/types';

const freshState = useAppStore.getState();

const prayed = (durationSeconds: number): PrayerSession => ({
  id: 's1',
  startedAt: new Date(Date.now() - durationSeconds * 1000),
  completedAt: new Date(),
  duration: durationSeconds,
  triggeredBy: null,
  completed: true,
});

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(freshState, true);
  mockUser = null;
  (db.getUserStats as jest.Mock).mockResolvedValue({ ...freshState.stats });
  (db.getTodaysPrayerSessions as jest.Mock).mockResolvedValue([]);
});

describe('how long the prayer was', () => {
  it('reads the session in seconds and says it in minutes', () => {
    useAppStore.setState({ todaysPrayers: [prayed(300)] });

    const { getByText } = render(<PrayerCompleteScreen />);

    expect(getByText('5 minutes with God')).toBeTruthy();
  });

  it('uses the singular for one minute', () => {
    useAppStore.setState({ todaysPrayers: [prayed(60)] });

    const { getByText } = render(<PrayerCompleteScreen />);

    expect(getByText('1 minute with God')).toBeTruthy();
  });

  it('does not call a sub-minute prayer "0 minutes"', () => {
    useAppStore.setState({ todaysPrayers: [prayed(45)] });

    const { getByText, queryByText } = render(<PrayerCompleteScreen />);

    expect(getByText('Less than a minute with God')).toBeTruthy();
    expect(queryByText('0 minutes with God')).toBeNull();
  });

  it('invents no duration when it has no record of the prayer', () => {
    const { getByText, queryByText } = render(<PrayerCompleteScreen />);

    expect(getByText('Time with God')).toBeTruthy();
    expect(queryByText('2 minutes with God')).toBeNull();
  });

  it('describes the prayer just finished, not the first of the day', () => {
    useAppStore.setState({ todaysPrayers: [prayed(600), prayed(120)] });

    const { getByText } = render(<PrayerCompleteScreen />);

    expect(getByText('2 minutes with God')).toBeTruthy();
  });
});

describe('the streak', () => {
  it('shows the streak the store holds', () => {
    useAppStore.setState({
      stats: { ...freshState.stats, currentStreak: 7 },
      todaysPrayers: [prayed(300)],
    });

    const { getByText } = render(<PrayerCompleteScreen />);

    expect(getByText('7')).toBeTruthy();
    expect(getByText('day streak')).toBeTruthy();
  });

  it("re-reads the account so it cannot show yesterday's streak", async () => {
    mockUser = { id: 'u1' };

    render(<PrayerCompleteScreen />);

    await waitFor(() => expect(db.getUserStats).toHaveBeenCalledWith('u1'));
  });

  it('counts how many prayers today', () => {
    useAppStore.setState({ todaysPrayers: [prayed(300), prayed(120)] });

    const { getByText } = render(<PrayerCompleteScreen />);

    expect(getByText('today')).toBeTruthy();
    expect(getByText('2')).toBeTruthy();
  });
});

describe('leaving the screen', () => {
  it('goes home', () => {
    const { getByText } = render(<PrayerCompleteScreen />);

    fireEvent.press(getByText('Return Home'));

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  it('offers no "continue to" an app iOS never named', () => {
    const { queryByText } = render(<PrayerCompleteScreen />);

    expect(queryByText(/Continue to/)).toBeNull();
  });
});
