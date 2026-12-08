/**
 * The intercept screen: the moment between reaching for a paused app and
 * praying. It has to tell the truth about what it is offering.
 */
import React from 'react';
import { Image } from 'react-native';
import { render, fireEvent, RenderResult } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('@/config/supabase', () => ({ supabase: { auth: {}, from: jest.fn() } }));
jest.mock('@/lib/database', () => ({
  getUserStats: jest.fn(),
  getTodaysPrayerSessions: jest.fn(),
  createPrayerSession: jest.fn(),
  updateUserStatsAfterPrayer: jest.fn(),
  getPrayerSchedule: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: jest.fn() }),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import InterceptScreen from '@/app/(modals)/intercept';
import { useAppStore } from '@/store/useAppStore';
import { getDailyScripture } from '@/lib/home';
import { DEFAULT_PRAYER_MINUTES } from '@/lib/prayerSession';
import { scriptures } from '@/constants/prayers';
import { PrayerScheduleItem } from '@/types';

const freshState = useAppStore.getState();

/** A prayer scheduled for right now, so it is the one that is due. */
function scheduleDueNow(duration: number): PrayerScheduleItem {
  const now = new Date();
  const time = `${now.getHours().toString().padStart(2, '0')}:${now
    .getMinutes()
    .toString()
    .padStart(2, '0')}`;

  return { id: 'due', name: 'Midday Prayer', time, duration, enabled: true };
}

/** Which of the app's verses the screen is currently showing. */
function shownReference(screen: RenderResult): string | null {
  return (
    scriptures.find((verse) => screen.queryByText(`— ${verse.reference}`))?.reference ?? null
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useAppStore.setState(freshState, true);
});

describe('the verse', () => {
  it('is the same verse Home shows today, not a random one', () => {
    const today = getDailyScripture(new Date());

    const { getByText } = render(<InterceptScreen />);

    expect(getByText(`"${today.text}"`)).toBeTruthy();
    expect(getByText(`— ${today.reference}`)).toBeTruthy();
  });

  it('does not change under the reader on a re-render', () => {
    const screen = render(<InterceptScreen />);
    const before = shownReference(screen);

    screen.rerender(<InterceptScreen />);

    expect(before).not.toBeNull();
    expect(shownReference(screen)).toBe(before);
  });
});

describe('the pause it offers', () => {
  it("names the scheduled prayer's own length, not a hardcoded two minutes", () => {
    useAppStore.setState({
      settings: { ...freshState.settings, prayerSchedule: [scheduleDueNow(12)] },
    });

    const { getByText } = render(<InterceptScreen />);

    expect(getByText('12 minute pause')).toBeTruthy();
  });

  it('falls back to the default length when no prayer is due', () => {
    const { getByText } = render(<InterceptScreen />);

    expect(getByText(`${DEFAULT_PRAYER_MINUTES} minute pause`)).toBeTruthy();
  });
});

describe('starting and declining', () => {
  it('starts a prayer and opens the one prayer screen', () => {
    const { getByText } = render(<InterceptScreen />);

    fireEvent.press(getByText('Begin Prayer'));

    expect(useAppStore.getState().currentPrayer).not.toBeNull();
    expect(mockReplace).toHaveBeenCalledWith('/(modals)/active-prayer');
  });

  it('leaves nothing in progress when the user says not now', () => {
    const { getByText } = render(<InterceptScreen />);

    fireEvent.press(getByText('Not now'));

    expect(useAppStore.getState().currentPrayer).toBeNull();
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('the app iOS will never name', () => {
  it('shows no blocked-app icon, because FamilyControls tokens are opaque', () => {
    const screen = render(<InterceptScreen />);

    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });
});
