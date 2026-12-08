/**
 * The app side of blocking: surfacing an open prayer window, keeping the
 * prayer screen uncovered, and only scheduling the account's real prayers.
 */
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { AppState } from 'react-native';

jest.mock('@/services/iosScreenTime', () => ({
  getActivePrayer: jest.fn(),
  schedulePrayerShields: jest.fn().mockResolvedValue(true),
  stopPrayerMonitoring: jest.fn().mockResolvedValue(true),
  EMPTY_APP_SELECTION: {},
  isScreenTimeAvailable: () => true,
  checkScreenTimeAuthorization: jest.fn().mockResolvedValue('approved'),
  getBlockedAppSelection: jest.fn().mockResolvedValue({}),
  selectAppsToBlock: jest.fn().mockResolvedValue({ cancelled: false, hasSelection: true }),
  countSelectedItems: () => 0,
  describeSelection: () => '',
}));
jest.mock('@/lib/database', () => ({}));
jest.mock('@/services/notificationService', () => ({}));

import { usePrayerStore } from '@/store/usePrayerStore';
import { useActivePrayer } from '@/hooks/useActivePrayer';
import { useShieldSync } from '@/hooks/useShieldSync';
import { useAppSelection } from '@/hooks/useAppSelection';
import { useAppStore } from '@/store/useAppStore';
import {
  getActivePrayer,
  schedulePrayerShields,
  stopPrayerMonitoring,
} from '@/services/iosScreenTime';

const mockActive = getActivePrayer as jest.Mock;
const schedule = [
  { id: 'm', name: 'Morning Prayer', time: '07:00', duration: 10, enabled: true, selectedPrayerId: 'p1' },
];
const open = { scheduleId: 'm', name: 'Morning Prayer', duration: 10 };

let foreground: (state: string) => void = () => {};

beforeEach(() => {
  jest.clearAllMocks();
  usePrayerStore.getState().hideLockScreen();
  mockActive.mockResolvedValue(null);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
    foreground = handler as (state: string) => void;
    return { remove: jest.fn() } as never;
  });
});

describe('useActivePrayer', () => {
  it('shows the lock screen when Sacred opens during a blocked window', async () => {
    mockActive.mockResolvedValue(open);
    renderHook(() => useActivePrayer(schedule));

    await waitFor(() => expect(usePrayerStore.getState().isLockScreenVisible).toBe(true));
    expect(usePrayerStore.getState()).toMatchObject({
      currentScheduleId: 'm',
      currentDuration: 10,
      currentPrayerId: 'p1',
    });
  });

  it('checks again when Sacred returns to the foreground', async () => {
    renderHook(() => useActivePrayer(schedule));
    await act(async () => {});
    mockActive.mockResolvedValue(open);

    await act(async () => foreground('active'));

    expect(usePrayerStore.getState().isLockScreenVisible).toBe(true);
  });

  it('does not cover a prayer already in progress', async () => {
    usePrayerStore.getState().showLockScreen('Morning Prayer', 'p1', 'm', 10);
    usePrayerStore.getState().startSession();
    mockActive.mockResolvedValue(open);

    renderHook(() => useActivePrayer(schedule));
    await act(async () => {});

    expect(usePrayerStore.getState().isLockScreenVisible).toBe(false);
  });
});

describe('startSession', () => {
  it('removes the overlay but remembers which prayer is being prayed', () => {
    usePrayerStore.getState().showLockScreen('Morning Prayer', 'p1', 'm', 10);
    usePrayerStore.getState().startSession();

    expect(usePrayerStore.getState()).toMatchObject({
      isLockScreenVisible: false,
      currentScheduleId: 'm',
      currentDuration: 10,
    });
  });
});

describe('useShieldSync', () => {
  const render = (userId: string | undefined, loadedFor: string | null, authReady = true) =>
    renderHook(() => useShieldSync({ authReady, userId, loadedFor, schedule }));

  it('waits for the account schedule instead of blocking at placeholder times', () => {
    render('user-1', null);
    expect(schedulePrayerShields).not.toHaveBeenCalled();
    expect(stopPrayerMonitoring).not.toHaveBeenCalled();
  });

  it('schedules once the account schedule has loaded', () => {
    render('user-1', 'user-1');
    expect(schedulePrayerShields).toHaveBeenCalledWith(schedule);
  });

  it('stops blocking after sign-out', () => {
    render(undefined, null);
    expect(stopPrayerMonitoring).toHaveBeenCalled();
  });

  it('leaves blocking alone while auth is still starting', () => {
    render(undefined, null, false);
    expect(stopPrayerMonitoring).not.toHaveBeenCalled();
  });
});

describe('choosing apps', () => {
  it('schedules blocking right after Screen Time access and a selection', async () => {
    useAppStore.setState({
      scheduleLoadedFor: 'user-1',
      settings: { ...useAppStore.getState().settings, prayerSchedule: schedule },
    });
    const { result } = renderHook(() => useAppSelection());

    await act(async () => {
      await result.current.openPicker();
    });

    expect(schedulePrayerShields).toHaveBeenCalledWith(schedule);
  });
});
