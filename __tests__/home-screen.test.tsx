/**
 * The Home screen renders the one thing to do next, and renders at all for a
 * brand-new account with no schedule, no sessions and no stats.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => unknown) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => callback(), []);
  },
}));

jest.mock('@/services/iosScreenTime', () => ({
  EMPTY_APP_SELECTION: {
    applicationCount: 0,
    categoryCount: 0,
    webDomainCount: 0,
    hasSelection: false,
  },
  countSelectedItems: (selection: { applicationCount?: number }) =>
    selection?.applicationCount ?? 0,
  getBlockedAppSelection: jest.fn().mockResolvedValue({}),
}));
jest.mock('@/lib/database', () => ({}));

// The app store reaches the notification scheduler to keep prayer reminders in
// step with the settings; Home has nothing to do with scheduling, and the real
// module pulls in expo-notifications' device-token registration on import.
jest.mock('@/services/notificationService', () => ({
  syncPrayerScheduleItems: jest.fn().mockResolvedValue({}),
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

// The real auth store reaches for Supabase and native Google Sign-In; Home only
// needs the signed-in user's display name.
const mockAuth: { user: unknown } = { user: null };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector(mockAuth),
}));
jest.mock('@/hooks/useRefreshUserData', () => ({ useRefreshUserData: () => {} }));

import HomeScreen from '@/app/(tabs)/index';
import { useAppStore } from '@/store/useAppStore';

const schedule = [
  { id: '1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
  { id: '2', name: 'Evening Prayer', time: '18:00', duration: 5, enabled: true },
];

function setState(overrides: Record<string, unknown> = {}) {
  const store = useAppStore.getState();
  useAppStore.setState({
    // Home re-reads the native selection on focus; keep that out of the render
    // so it cannot settle after the test has finished.
    refreshAppSelection: async () => useAppStore.getState().appSelection,
    settings: { ...store.settings, prayerSchedule: schedule },
    todaysPrayers: [],
    currentPrayer: null,
    appSelection: {
      applicationCount: 8,
      categoryCount: 0,
      webDomainCount: 0,
      hasSelection: true,
    },
    ...overrides,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockAuth.user = { user_metadata: { full_name: 'Abbot Tubeine' } };
  setState();
});

afterEach(() => {
  jest.useRealTimers();
});

it('greets the user by first name', () => {
  jest.setSystemTime(new Date(2026, 11, 7, 6, 30));
  setState();

  render(<HomeScreen />);

  expect(screen.getByText(/Good morning, Abbot/)).toBeTruthy();
});

it('points at the next prayer when none is overdue', () => {
  jest.setSystemTime(new Date(2026, 11, 7, 6, 30));
  setState();

  render(<HomeScreen />);

  expect(screen.getByText('NEXT')).toBeTruthy();
  expect(screen.getAllByText('Morning Prayer').length).toBeGreaterThan(0);
  expect(screen.getByText('Pray now')).toBeTruthy();
});

it('calls out a missed prayer instead of the next one', () => {
  jest.setSystemTime(new Date(2026, 11, 7, 10, 0));
  setState();

  render(<HomeScreen />);

  expect(screen.getByText('MISSED')).toBeTruthy();
  expect(screen.getByText('Pray it now')).toBeTruthy();
});

it('shows what the blocker did today', () => {
  jest.setSystemTime(new Date(2026, 11, 7, 10, 0));
  setState({
    todaysPrayers: [
      {
        id: 'a',
        startedAt: new Date(2026, 11, 7, 7, 5),
        completedAt: new Date(2026, 11, 7, 7, 10),
        duration: 300,
        triggeredBy: 'app-token',
        completed: true,
      },
    ],
  });

  render(<HomeScreen />);

  expect(screen.getByText('PROTECTION ACTIVE')).toBeTruthy();
  expect(screen.getByText('8')).toBeTruthy();
  expect(screen.getByText('5m')).toBeTruthy();
});

it('renders for a brand-new account with nothing set up', () => {
  jest.setSystemTime(new Date(2026, 11, 7, 10, 0));
  mockAuth.user = null;
  setState({
    settings: { ...useAppStore.getState().settings, prayerSchedule: [] },
    appSelection: {
      applicationCount: 0,
      categoryCount: 0,
      webDomainCount: 0,
      hasSelection: false,
    },
  });

  render(<HomeScreen />);

  expect(screen.getByText('No prayer times yet')).toBeTruthy();
  expect(screen.getByText('PROTECTION OFF')).toBeTruthy();
  // No fabricated history for an account that has prayed nothing.
  expect(screen.queryByText(/kept/)).toBeNull();
});
