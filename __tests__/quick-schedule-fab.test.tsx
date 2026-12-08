/**
 * Home's floating button really schedules a prayer.
 *
 * The button this restores was broken in three ways: it pushed the full
 * schedule modal instead of the quick sheet (which was unreachable dead code),
 * its save handler had no else branch so a "Once" prayer was dropped in
 * silence, and new ids came from the schedule's length. These tests hold the
 * replacement to the opposite: the sheet opens, the prayer reaches Supabase and
 * the timeline, and nothing the user types is thrown away without a word.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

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
  countSelectedItems: () => 0,
  getBlockedAppSelection: jest.fn().mockResolvedValue({}),
}));

const mockCreate = jest.fn();
jest.mock('@/lib/database', () => ({
  createPrayerScheduleItem: (...args: unknown[]) => mockCreate(...args),
}));

// The app store keeps prayer reminders in step with the schedule; the real
// module pulls in expo-notifications' device-token registration on import.
const mockSync = jest.fn().mockResolvedValue({});
jest.mock('@/services/notificationService', () => ({
  syncPrayerScheduleItems: (...args: unknown[]) => mockSync(...args),
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

/**
 * The iOS time spinner is a native view with no accessible way to set a time
 * from a test, so it stands in as a button that reports one fixed change. The
 * assertions are all on what the app then stores, never on this stand-in.
 */
const PICKED_TIME = new Date(2026, 11, 7, 21, 15);
jest.mock('@react-native-community/datetimepicker', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText, TouchableOpacity: RNTouchable } = require('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactLib = require('react');

  return {
    __esModule: true,
    default: ({ onChange, testID }: { onChange: (e: unknown, d?: Date) => void; testID?: string }) =>
      ReactLib.createElement(
        RNTouchable,
        {
          testID,
          accessibilityRole: 'button',
          accessibilityLabel: 'pick a different time',
          onPress: () => onChange({ type: 'set' }, new Date(2026, 11, 7, 21, 15)),
        },
        ReactLib.createElement(RNText, null, 'time spinner')
      ),
  };
});

const mockAuth: { user: unknown } = { user: null };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector(mockAuth),
}));
jest.mock('@/hooks/useRefreshUserData', () => ({ useRefreshUserData: () => {} }));

import HomeScreen from '@/app/(tabs)/index';
import { useAppStore } from '@/store/useAppStore';
import { FAB_CLEARANCE } from '@/components/ui/FloatingActionButton';
import { PrayerScheduleItem } from '@/types';

/** 6:32 am — the sheet's picker therefore opens on the next quarter, 6:45 am. */
const NOW = new Date(2026, 11, 7, 6, 32, 0, 0);
const DEFAULT_PICKED_TIME = '06:45';

function setSchedule(schedule: PrayerScheduleItem[]) {
  const store = useAppStore.getState();
  useAppStore.setState({
    refreshAppSelection: async () => useAppStore.getState().appSelection,
    settings: { ...store.settings, prayerSchedule: schedule },
    todaysPrayers: [],
    currentPrayer: null,
  });
}

function openSheet() {
  fireEvent.press(screen.getByLabelText('Schedule a prayer time'));
}

async function save() {
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Add this prayer time'));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  mockAuth.user = { id: 'user-1', user_metadata: { full_name: 'Abbot Tubeine' } };
  mockCreate.mockResolvedValue({
    id: 'row-uuid',
    name: 'Evening Prayer',
    time: DEFAULT_PICKED_TIME,
    duration: 5,
    enabled: true,
  });
  setSchedule([]);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('the floating button', () => {
  it('is on Home, labelled for what it does', () => {
    render(<HomeScreen />);

    const fab = screen.getByLabelText('Schedule a prayer time');

    expect(fab).toBeTruthy();
    expect(fab.props.accessibilityRole).toBe('button');
  });

  it('is not offered with nobody signed in, because the schedule is per-account', () => {
    mockAuth.user = null;
    render(<HomeScreen />);

    expect(screen.queryByLabelText('Schedule a prayer time')).toBeNull();
  });

  it('opens the quick sheet rather than pushing the full schedule screen', () => {
    render(<HomeScreen />);

    openSheet();

    expect(screen.getByText('New prayer time')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('leaves room below the day timeline so it cannot cover the last row', () => {
    render(<HomeScreen />);

    const spacer = screen.getByTestId('home-bottom-spacer');

    expect(spacer.props.style.height).toBeGreaterThanOrEqual(FAB_CLEARANCE);
  });
});

describe('the quick schedule sheet', () => {
  it('stores the prayer time and shows it on the timeline', async () => {
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Name it Evening Prayer'));
    await save();

    expect(mockCreate).toHaveBeenCalledWith('user-1', {
      name: 'Evening Prayer',
      time: DEFAULT_PICKED_TIME,
      duration: 5,
      enabled: true,
    });
    // The stored row's id is what the store keeps, so a later edit or delete
    // reaches the right row.
    expect(useAppStore.getState().settings.prayerSchedule).toEqual([
      { id: 'row-uuid', name: 'Evening Prayer', time: DEFAULT_PICKED_TIME, duration: 5, enabled: true },
    ]);
    // Saved, so the sheet is gone and the new time is on Home.
    expect(screen.queryByText('New prayer time')).toBeNull();
    expect(screen.getAllByText('Evening Prayer').length).toBeGreaterThan(0);
  });

  it('saves the time picked in the spinner', async () => {
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Name it Night Prayer'));
    fireEvent.press(screen.getByTestId('quick-schedule-time-picker'));
    await save();

    expect(mockCreate).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ time: '21:15', name: 'Night Prayer' })
    );
    expect(PICKED_TIME.getHours()).toBe(21);
  });

  it('starts from the length the user already prays for', async () => {
    setSchedule([
      { id: 'a', name: 'Morning Prayer', time: '07:00', duration: 20, enabled: true },
      { id: 'b', name: 'Midday Prayer', time: '12:00', duration: 20, enabled: true },
    ]);
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Name it Evening Prayer'));
    await save();

    expect(mockCreate).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ duration: 20 })
    );
  });

  it('offers no repeat choice, because a one-off prayer cannot be stored', () => {
    render(<HomeScreen />);

    openSheet();

    expect(screen.queryByText('Once')).toBeNull();
    expect(screen.getByText(/every day/i)).toBeTruthy();
  });

  it('will not schedule a prayer with no name', async () => {
    render(<HomeScreen />);
    openSheet();

    await save();

    expect(screen.getByText('Give this prayer time a name.')).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('names the prayer that already holds the time', async () => {
    setSchedule([
      { id: 'a', name: 'Morning Prayer', time: DEFAULT_PICKED_TIME, duration: 5, enabled: true },
    ]);
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Name it Evening Prayer'));
    await save();

    expect(screen.getByText('Morning Prayer is already set for 6:45 AM.')).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('keeps a typed name over a tapped one', async () => {
    render(<HomeScreen />);
    openSheet();

    fireEvent.changeText(screen.getByLabelText('Prayer name'), 'Vespers');
    await save();

    expect(mockCreate).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ name: 'Vespers' })
    );
  });

  it('takes the prayer time back off the schedule when the write fails', async () => {
    mockCreate.mockRejectedValue(new Error('offline'));
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Name it Evening Prayer'));
    await save();

    expect(useAppStore.getState().settings.prayerSchedule).toEqual([]);
    expect(screen.getByText(/could not save/i)).toBeTruthy();
    // Still open, so the user can try again rather than lose what they entered.
    expect(screen.getByText('New prayer time')).toBeTruthy();
  });

  it('closes without scheduling anything', () => {
    render(<HomeScreen />);
    openSheet();

    fireEvent.press(screen.getByLabelText('Close without scheduling'));

    expect(screen.queryByText('New prayer time')).toBeNull();
    expect(useAppStore.getState().settings.prayerSchedule).toEqual([]);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
