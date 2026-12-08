/**
 * The Journey screen owns history: a real multi-week map, badges and the shape
 * of the user's day. It must not repeat what Home already shows, and it must
 * show nothing at all rather than something invented.
 */
import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react-native';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => unknown) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => callback(), [callback]);
  },
}));

const mockGetPrayerSessionsSince = jest.fn();
jest.mock('@/lib/database', () => ({
  getPrayerSessionsSince: (...args: unknown[]) => mockGetPrayerSessionsSince(...args),
}));

jest.mock('@/services/iosScreenTime', () => ({
  EMPTY_APP_SELECTION: {
    applicationCount: 0,
    categoryCount: 0,
    webDomainCount: 0,
    hasSelection: false,
  },
  countSelectedItems: () => 0,
  getBlockedAppSelection: jest.fn().mockResolvedValue({}),
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const mockAuth: { user: { id: string } | null } = { user: { id: 'u1' } };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector(mockAuth),
}));
jest.mock('@/hooks/useRefreshUserData', () => ({ useRefreshUserData: () => {} }));

import JourneyScreen from '@/app/(tabs)/journey';
import { useAppStore } from '@/store/useAppStore';
import { PrayerSession } from '@/types';

const TODAY = new Date(2026, 11, 7, 12, 0, 0); // Monday, 7 Dec 2026

function session(id: string, startedAt: Date, overrides: Partial<PrayerSession> = {}): PrayerSession {
  return {
    id,
    startedAt,
    completedAt: startedAt,
    duration: 300,
    triggeredBy: null,
    completed: true,
    ...overrides,
  };
}

function setStats(overrides: Record<string, unknown> = {}) {
  const store = useAppStore.getState();
  useAppStore.setState({
    stats: {
      ...store.stats,
      currentStreak: 0,
      longestStreak: 0,
      bestStreak: 0,
      totalPrayers: 0,
      totalMinutes: 0,
      weeklyPrayers: [0, 0, 0, 0, 0, 0, 0],
      ...overrides,
    },
  });
}

/** Renders and lets the history promise settle. */
async function renderScreen() {
  const view = render(<JourneyScreen />);
  await act(async () => {});
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(TODAY);
  mockAuth.user = { id: 'u1' };
  mockGetPrayerSessionsSince.mockResolvedValue([]);
  setStats();
});

afterEach(() => {
  jest.useRealTimers();
});

it('tells a brand-new account what will appear here', async () => {
  await renderScreen();

  expect(screen.getByText('Your journey starts with one prayer')).toBeTruthy();
  expect(screen.getByText('A 12-week map of every day you pray')).toBeTruthy();
  // Nothing is drawn for a history that does not exist.
  expect(screen.queryByLabelText(/Prayer history for the last/)).toBeNull();
  expect(screen.queryByText('0h 0m')).toBeNull();
});

it('reads twelve weeks of history for the signed-in account', async () => {
  await renderScreen();

  expect(mockGetPrayerSessionsSince).toHaveBeenCalledTimes(1);
  const [userId, since] = mockGetPrayerSessionsSince.mock.calls[0];
  expect(userId).toBe('u1');
  // The Monday that opens the twelve-week window.
  expect((since as Date).toDateString()).toBe(new Date(2026, 8, 21).toDateString());
});

it('asks for nothing at all when no one is signed in', async () => {
  mockAuth.user = null;

  await renderScreen();

  expect(mockGetPrayerSessionsSince).not.toHaveBeenCalled();
  expect(screen.getByText('Your journey starts with one prayer')).toBeTruthy();
});

it('draws a day with no prayers as empty, not nearly empty', async () => {
  mockGetPrayerSessionsSince.mockResolvedValue([session('a', new Date(2026, 11, 7, 7, 0))]);
  setStats({ totalPrayers: 1, totalMinutes: 5 });

  await renderScreen();

  const prayed = screen.getByTestId('heat-day-2026-12-07');
  const quiet = screen.getByTestId('heat-day-2026-12-02');
  const alsoQuiet = screen.getByTestId('heat-day-2026-11-30');

  // Every day without a prayer is drawn exactly alike, and never like a day
  // that had one.
  expect(quiet.props.fill).toEqual(alsoQuiet.props.fill);
  expect(quiet.props.fill).not.toEqual(prayed.props.fill);
  expect(quiet.props.fillOpacity).toBe(1);

  // Size carries no value here, so a zero day cannot be drawn as "a little".
  expect(quiet.props.height).toBe(prayed.props.height);
  expect(quiet.props.width).toBe(prayed.props.width);

  // Tomorrow has not happened, so it is not drawn at all.
  expect(screen.queryByTestId('heat-day-2026-12-08')).toBeNull();
});

it('summarises the heat map for someone who cannot see it', async () => {
  mockGetPrayerSessionsSince.mockResolvedValue([
    session('a', new Date(2026, 11, 7, 7, 0)),
    session('b', new Date(2026, 11, 7, 18, 0)),
    session('c', new Date(2026, 11, 2, 7, 0)),
  ]);
  setStats({ totalPrayers: 3, totalMinutes: 15 });

  await renderScreen();

  expect(
    screen.getByLabelText(
      'Prayer history for the last 12 weeks. Prayed on 2 of 78 days, 3 prayers in all. Busiest day: 2 prayers.'
    )
  ).toBeTruthy();
});

it('breaks the day down by when the user actually prays', async () => {
  mockGetPrayerSessionsSince.mockResolvedValue([
    session('a', new Date(2026, 11, 7, 7, 0)),
    session('b', new Date(2026, 11, 6, 7, 30)),
    session('c', new Date(2026, 11, 5, 19, 0)),
  ]);
  setStats({ totalPrayers: 3, totalMinutes: 15 });

  await renderScreen();

  expect(screen.getByText('WHEN YOU PRAY')).toBeTruthy();
  expect(screen.getByText('Mostly early morning')).toBeTruthy();
  expect(
    screen.getByLabelText(/When you pray, across 3 prayers\. Early morning 2/)
  ).toBeTruthy();
});

it('shows a sub-hour total in minutes alone', async () => {
  setStats({ totalPrayers: 4, totalMinutes: 23 });

  await renderScreen();

  expect(screen.getByText('23m')).toBeTruthy();
  expect(screen.queryByText('0h 23m')).toBeNull();
});

it('shows the best streak the database keeps, not the mirror of it', async () => {
  // The store can leave longestStreak behind; best_streak is the column the
  // prayer RPC always raises.
  setStats({ totalPrayers: 40, totalMinutes: 300, longestStreak: 2, bestStreak: 11 });

  await renderScreen();

  expect(screen.getByText('11')).toBeTruthy();
  expect(screen.queryByText('2')).toBeNull();
});

it('leaves today to the Home screen', async () => {
  setStats({ totalPrayers: 40, totalMinutes: 300, currentStreak: 3, bestStreak: 11 });

  await renderScreen();

  expect(screen.queryByText('This Week')).toBeNull();
  expect(screen.queryByText('day streak')).toBeNull();
  expect(screen.queryByText(/prayers this week/)).toBeNull();
});

it('marks badges earned as their thresholds are met', async () => {
  setStats({ totalPrayers: 12, totalMinutes: 75, currentStreak: 3, bestStreak: 11 });

  await renderScreen();

  expect(screen.getByText('2 of 5 earned')).toBeTruthy();
  expect(screen.getByText('An Hour With God')).toBeTruthy();
  expect(screen.getByText('3 of 7 days')).toBeTruthy();
});

it('says so when the history cannot be read, rather than drawing zeros', async () => {
  mockGetPrayerSessionsSince.mockRejectedValue(new Error('offline'));
  setStats({ totalPrayers: 12, totalMinutes: 75, bestStreak: 4 });

  await renderScreen();

  expect(screen.getByText('We could not read your history just now.')).toBeTruthy();
  expect(screen.queryByLabelText(/Prayer history for the last/)).toBeNull();
});

it('offers a first-run route into setting prayer times', async () => {
  await renderScreen();

  fireEvent.press(screen.getByLabelText('Set your prayer times'));

  expect(mockPush).toHaveBeenCalledWith('/(modals)/prayer-schedule');
});
