/**
 * The last onboarding step asks how often the user wants to pause, and that
 * answer has to become their actual prayer schedule.
 *
 * It used to store settings.frequency and nothing else — a value no screen
 * read — and every account landed on Home with the same empty placeholder
 * schedule. These cover the write itself, its ordering against the router
 * flip into tabs, and the three ways it can go wrong without trapping the
 * user in the flow.
 */
import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { PrayerScheduleItem } from '@/types';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock('@/config/supabase', () => ({
  supabase: { auth: {}, from: jest.fn() },
}));

jest.mock('@/lib/database', () => ({
  updateUserSettings: jest.fn(),
  getPrayerSchedule: jest.fn(),
  createPrayerScheduleItem: jest.fn(),
  getOnboardingCompleted: jest.fn(),
  setOnboardingCompleted: jest.fn(),
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn(),
  updateUserStatsAfterPrayer: jest.fn(),
}));

jest.mock('@/services/iosScreenTime', () => ({
  EMPTY_APP_SELECTION: {
    applicationCount: 0,
    categoryCount: 0,
    webDomainCount: 0,
    hasSelection: false,
  },
  getBlockedAppSelection: jest.fn().mockResolvedValue({}),
}));

const mockAuth: { user: { id: string } | null } = { user: { id: 'user-123' } };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector: (state: unknown) => unknown) => selector(mockAuth),
}));

import FrequencyScreen from '@/app/(onboarding)/frequency';
import { buildScheduleForFrequency } from '@/lib/onboarding';
import { useAppStore } from '@/store/useAppStore';
import * as db from '@/lib/database';

const database = db as unknown as {
  updateUserSettings: jest.Mock;
  getPrayerSchedule: jest.Mock;
  createPrayerScheduleItem: jest.Mock;
};

/** What the store held at the moment onboarding completed. */
let atCompletion: {
  schedule: PrayerScheduleItem[];
  loadedFor: string | null;
} | null = null;

let completeOnboarding: jest.Mock;

/** Prayer-schedule rows the fake database is holding for the account. */
let rows: PrayerScheduleItem[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});

  atCompletion = null;
  mockAuth.user = { id: 'user-123' };

  // A brand-new account: no prayer times yet. The fake keeps its rows, so a
  // later read sees what was just written — the screen reads the schedule
  // back after seeding it.
  rows = [];
  database.getPrayerSchedule.mockImplementation(async () => [...rows]);
  database.createPrayerScheduleItem.mockImplementation(
    async (_userId: string, item: Omit<PrayerScheduleItem, 'id'>) => {
      const created = { ...item, id: `db-${item.time}` };
      rows.push(created);
      return created;
    }
  );
  database.updateUserSettings.mockResolvedValue(undefined);

  completeOnboarding = jest.fn(async () => {
    const state = useAppStore.getState();
    atCompletion = {
      schedule: state.settings.prayerSchedule,
      loadedFor: state.scheduleLoadedFor,
    };
    useAppStore.setState({ isOnboarded: true, onboardingStatus: 'ready' });
  });

  useAppStore.setState({
    isOnboarded: false,
    onboardingStatus: 'ready',
    scheduleLoadedFor: null,
    settings: { ...useAppStore.getState().settings, prayerSchedule: [] },
    completeOnboarding,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function setUpSacred() {
  await act(async () => {
    fireEvent.press(screen.getByText('Set Up Sacred'));
  });
}

it('writes the schedule the chosen frequency asks for', async () => {
  render(<FrequencyScreen />);

  fireEvent.press(screen.getByText('Once daily'));
  await setUpSacred();

  const written = database.createPrayerScheduleItem.mock.calls.map(([, item]) => item);
  expect(written).toEqual(
    buildScheduleForFrequency('once').map(({ id, ...rest }) => rest)
  );
  expect(database.createPrayerScheduleItem).toHaveBeenCalledWith('user-123', expect.anything());
});

it('writes the denser rhythm when the user asks for every interruption', async () => {
  render(<FrequencyScreen />);

  fireEvent.press(screen.getByText('Every time'));
  await setUpSacred();

  expect(database.createPrayerScheduleItem.mock.calls.map(([, item]) => item.time)).toEqual(
    buildScheduleForFrequency('every').map((item) => item.time)
  );
});

it('still records the frequency the user picked', async () => {
  render(<FrequencyScreen />);

  fireEvent.press(screen.getByText('Once daily'));
  await setUpSacred();

  expect(database.updateUserSettings).toHaveBeenCalledWith('user-123', { frequency: 'once' });
  expect(useAppStore.getState().settings.frequency).toBe('once');
});

it('has the account schedule in the store before the router leaves onboarding', async () => {
  // completeOnboarding flips the router into tabs. If the schedule is not in
  // the store by then, Home renders "No prayer times yet" and useShieldSync
  // has nothing to register with iOS.
  render(<FrequencyScreen />);

  fireEvent.press(screen.getByText('A few times'));
  await setUpSacred();

  expect(atCompletion).not.toBeNull();
  expect(atCompletion!.schedule.map((item) => item.time)).toEqual(['07:00', '12:30', '21:00']);
  // The shield sync only registers blocking once the schedule it holds is
  // known to belong to this account.
  expect(atCompletion!.loadedFor).toBe('user-123');
});

it('leaves onboarding only after the schedule is saved', async () => {
  render(<FrequencyScreen />);

  await setUpSacred();

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)'));
  expect(completeOnboarding).toHaveBeenCalled();
  expect(database.createPrayerScheduleItem).toHaveBeenCalledTimes(3);
});

it('never overwrites a schedule the account already has', async () => {
  const existing: PrayerScheduleItem[] = [
    { id: 'kept', name: 'Fajr', time: '05:10', duration: 7, enabled: true },
  ];
  rows = [...existing];

  render(<FrequencyScreen />);

  fireEvent.press(screen.getByText('Every time'));
  await setUpSacred();

  expect(database.createPrayerScheduleItem).not.toHaveBeenCalled();
  expect(atCompletion!.schedule).toEqual(existing);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
});

it('lets the user in when the schedule write fails', async () => {
  database.createPrayerScheduleItem.mockRejectedValue(new Error('offline'));

  render(<FrequencyScreen />);
  await setUpSacred();

  // A failed write is retried from the schedule screen later; it must not
  // strand the user on the last step of onboarding.
  expect(completeOnboarding).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
});

it('does not seed over a schedule it could not read', async () => {
  database.getPrayerSchedule.mockRejectedValue(new Error('offline'));

  render(<FrequencyScreen />);
  await setUpSacred();

  // A failed read is not an empty slate: seeding here could duplicate every
  // prayer time the account already has.
  expect(database.createPrayerScheduleItem).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
});

it('completes locally when there is no account to write against', async () => {
  mockAuth.user = null;

  render(<FrequencyScreen />);
  await setUpSacred();

  expect(database.getPrayerSchedule).not.toHaveBeenCalled();
  expect(database.createPrayerScheduleItem).not.toHaveBeenCalled();
  expect(completeOnboarding).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
});

it('writes once however many times the button is pressed', async () => {
  render(<FrequencyScreen />);

  await act(async () => {
    fireEvent.press(screen.getByText('Set Up Sacred'));
    fireEvent.press(screen.getByText('Set Up Sacred'));
  });

  expect(database.createPrayerScheduleItem).toHaveBeenCalledTimes(3);
});

it('exposes each rhythm to assistive technology', async () => {
  render(<FrequencyScreen />);

  const option = screen.getByLabelText('A few times. Brief pauses throughout the day');
  expect(option).toBeTruthy();
  expect(option.props.accessibilityRole).toBe('radio');
  expect(option.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));

  expect(screen.getByLabelText('Once daily. A single intentional moment').props.accessibilityState)
    .toEqual(expect.objectContaining({ selected: false }));
});
