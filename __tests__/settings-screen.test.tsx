/**
 * Every row on the Settings screen does something, and the things it offers to
 * change are things the app actually reads.
 */
import React from 'react';
import { Alert, Linking, Share } from 'react-native';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '4.5.6' } },
}));

const mockIsAvailableAsync = jest.fn();
const mockRequestReview = jest.fn();
jest.mock('expo-store-review', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  requestReview: (...args: unknown[]) => mockRequestReview(...args),
}));

jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserSettings: jest.fn().mockRejectedValue(new Error('not used')),
  updateUserSettings: jest.fn().mockResolvedValue({}),
  getPrayerSchedule: jest.fn(),
  getOnboardingCompleted: jest.fn(),
  setOnboardingCompleted: jest.fn(),
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn(),
  updateUserStatsAfterPrayer: jest.fn(),
}));
jest.mock('@/services/notificationService', () => ({
  syncPrayerScheduleItems: jest.fn().mockResolvedValue({}),
}));

// The real auth store reaches for Supabase and native Google Sign-In.
const mockSignOut = jest.fn().mockResolvedValue(undefined);
const mockAuth = {
  user: { id: 'u1', email: 'someone@example.com', user_metadata: {} } as unknown,
  signOut: mockSignOut,
};
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: () => mockAuth,
}));

jest.mock('@/hooks/useAppSelection', () => ({
  useAppSelection: () => ({ label: '8 apps', isBusy: false, openPicker: jest.fn() }),
}));

import SettingsScreen from '@/app/(tabs)/settings';
import { useAppStore } from '@/store/useAppStore';

const fresh = useAppStore.getState();
const schedule = [
  { id: '1', name: 'Morning Prayer', time: '07:00', duration: 5, enabled: true },
];

let updateSettings: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  updateSettings = jest.fn().mockResolvedValue(undefined);
  useAppStore.setState(fresh, true);
  useAppStore.setState({
    settings: { ...fresh.settings, prayerSchedule: schedule },
    updateSettings: updateSettings as never,
  });
  mockIsAvailableAsync.mockResolvedValue(true);
  mockRequestReview.mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('rows that promised navigation and did nothing', () => {
  it('no longer offers Pause Duration, which nothing in the app reads', () => {
    render(<SettingsScreen />);
    expect(screen.queryByText('Pause Duration')).toBeNull();
  });

  it('no longer offers Prayer Style, which nothing in the app reads', () => {
    render(<SettingsScreen />);
    expect(screen.queryByText('Prayer Style')).toBeNull();
  });

  it('no longer offers Upgrade to Premium, which takes no money yet', () => {
    render(<SettingsScreen />);

    expect(screen.queryByText('Upgrade to Premium')).toBeNull();
    expect(mockPush).not.toHaveBeenCalledWith('/(modals)/upgrade');
  });

  it('opens a picker for Daily Goal and persists the choice to the account', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Daily Goal, currently 5 times'));
    fireEvent.press(await screen.findByLabelText('8 times'));

    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ dailyGoal: 8 }, 'u1'));
  });

  it('opens the privacy policy inside the app instead of a link that does not exist', () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Privacy Policy'));

    expect(mockPush).toHaveBeenCalledWith('/(modals)/privacy');
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('opens the in-app FAQ for Help & Support', () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Help & Support'));

    expect(mockPush).toHaveBeenCalledWith('/(modals)/help');
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  /**
   * The numeric App Store id is still unfilled, and Apple's prompt does not
   * need it: the row must offer the prompt regardless.
   */
  it('asks the system for a review even though the App Store id is unfilled', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Rate the App'));

    await waitFor(() => expect(mockRequestReview).toHaveBeenCalled());
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('shares Sacred when neither the prompt nor an App Store listing is available', async () => {
    mockIsAvailableAsync.mockResolvedValue(false);
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Rate the App'));

    await waitFor(() => expect(Share.share).toHaveBeenCalled());
    expect(mockRequestReview).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('opens the system share sheet for Share Sacred', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Share Sacred'));

    await waitFor(() => expect(Share.share).toHaveBeenCalled());
    expect((Share.share as jest.Mock).mock.calls[0][0].message).toContain('Sacred');
  });

  it('opens a real About screen rather than a sheet with nothing in it', () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('About Sacred'));

    expect(mockPush).toHaveBeenCalledWith('/(modals)/about');
  });
});

describe('prayer reminders', () => {
  it('offers a reminders switch reflecting the stored preference', () => {
    render(<SettingsScreen />);
    expect(screen.getByLabelText('Prayer Reminders')).toBeTruthy();
  });

  it('persists switching reminders off', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Prayer Reminders'));

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ notificationsEnabled: false }, 'u1')
    );
  });

  it('persists switching reminders back on', async () => {
    useAppStore.setState({
      settings: { ...fresh.settings, prayerSchedule: schedule, notificationsEnabled: false },
    });
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Prayer Reminders'));

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ notificationsEnabled: true }, 'u1')
    );
  });
});

describe('grace days', () => {
  it('offers the grace-day switch that the streak logic reads', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Grace Days'));

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ graceDaysEnabled: false }, 'u1')
    );
  });

  it('persists how many grace days a month the streak forgives', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Grace Days a Month, currently 2 days'));
    fireEvent.press(await screen.findByLabelText('4 days'));

    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ maxGraceDays: 4 }, 'u1'));
  });

  it('persists how many grace days may run back to back', async () => {
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Consecutive Grace Days, currently 1 day'));
    fireEvent.press(await screen.findByLabelText('2 days'));

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({ maxConsecutiveGraceDays: 2 }, 'u1')
    );
  });

  it('hides the grace-day limits while grace days are switched off', () => {
    useAppStore.setState({
      settings: { ...fresh.settings, prayerSchedule: schedule, graceDaysEnabled: false },
    });
    render(<SettingsScreen />);

    expect(screen.queryByText('Grace Days a Month')).toBeNull();
  });
});

describe('a failed write', () => {
  it('says so rather than leaving a value on screen that was never saved', async () => {
    updateSettings.mockRejectedValue(new Error('offline'));
    render(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText('Prayer Reminders'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  });
});

describe('version', () => {
  it('reads the real app version rather than a hardcoded one', () => {
    render(<SettingsScreen />);
    expect(screen.getByText('Version 4.5.6')).toBeTruthy();
  });
});
