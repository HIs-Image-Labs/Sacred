/**
 * The Prayers library screen: what it shows a signed-out visitor, that its
 * destructive actions are reachable without a hidden gesture, that search
 * narrows the list, and that assistive technology can read all of it.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { UserPrayer } from '@/types';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useFocusEffect: (callback: () => unknown) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(() => callback(), [callback]);
  },
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

// The real auth store reaches for Supabase and native Google Sign-In. The
// screen reads the store both by selector and by destructuring, so the mock
// has to support both call shapes.
const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector?: (state: unknown) => unknown) =>
    selector ? selector(mockAuth) : mockAuth,
}));

const mockGetUserPrayers = jest.fn();
const mockGetFavoritePrayers = jest.fn();
const mockGetUserPrayersByCollection = jest.fn();
const mockGetPrayerCollections = jest.fn();
const mockUpdateUserPrayer = jest.fn();
const mockDeleteUserPrayer = jest.fn();

jest.mock('@/lib/database', () => ({
  getUserPrayers: (...args: unknown[]) => mockGetUserPrayers(...args),
  getFavoritePrayers: (...args: unknown[]) => mockGetFavoritePrayers(...args),
  getUserPrayersByCollection: (...args: unknown[]) => mockGetUserPrayersByCollection(...args),
  getPrayerCollections: (...args: unknown[]) => mockGetPrayerCollections(...args),
  updateUserPrayer: (...args: unknown[]) => mockUpdateUserPrayer(...args),
  deleteUserPrayer: (...args: unknown[]) => mockDeleteUserPrayer(...args),
}));

import PrayersScreen from '@/app/(tabs)/prayers';

function prayer(overrides: Partial<UserPrayer> = {}): UserPrayer {
  return {
    id: 'p1',
    title: 'Morning Offering',
    excerpt: 'Lord, I offer you this day',
    fullText: 'All my prayers, works, joys and sufferings.',
    isFavorite: false,
    sortOrder: 1,
    createdAt: new Date(2026, 11, 7),
    ...overrides,
  };
}

const MORNING = prayer();
const ROSARY = prayer({
  id: 'p2',
  title: 'Rosary',
  excerpt: 'Hail Mary, full of grace',
  fullText: undefined,
  isFavorite: true,
  sortOrder: 2,
});

/** Renders and waits for the initial fetch to settle. */
async function renderScreen() {
  const view = render(<PrayersScreen />);
  await waitFor(() => expect(screen.queryByText('Loading prayers...')).toBeNull());
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.user = { id: 'user-1' };
  mockGetUserPrayers.mockResolvedValue([MORNING, ROSARY]);
  mockGetFavoritePrayers.mockResolvedValue([ROSARY]);
  mockGetUserPrayersByCollection.mockResolvedValue([]);
  mockGetPrayerCollections.mockResolvedValue([
    { id: 'c1', name: 'Daily', color: 'teal', sortOrder: 1 },
  ]);
  mockUpdateUserPrayer.mockResolvedValue(undefined);
  mockDeleteUserPrayer.mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a signed-out visitor', () => {
  beforeEach(() => {
    mockAuth.user = null;
  });

  it('is asked to sign in, not shown prayers nobody wrote', async () => {
    await renderScreen();

    expect(screen.getByText('Sign in to see your prayers')).toBeTruthy();
    // The two invented placeholder prayers must not appear anywhere.
    expect(screen.queryByText('Morning Offering')).toBeNull();
    expect(screen.queryByText('Evening Reflection')).toBeNull();
    // Nor should it pretend the library is simply empty.
    expect(screen.queryByText('No Prayers Yet')).toBeNull();
  });

  it('offers a way back to sign-in', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Sign in'));

    expect(mockPush).toHaveBeenCalledWith('/(onboarding)/sign-in');
  });

  it('does not ask the database for a signed-out account', async () => {
    await renderScreen();

    expect(mockGetUserPrayers).not.toHaveBeenCalled();
    expect(mockGetPrayerCollections).not.toHaveBeenCalled();
  });
});

describe('the prayer list', () => {
  it('shows the prayers the account actually has', async () => {
    await renderScreen();

    expect(screen.getByText('Morning Offering')).toBeTruthy();
    expect(screen.getByText('Rosary')).toBeTruthy();
  });

  it('labels each card for assistive technology', async () => {
    await renderScreen();

    expect(screen.getByLabelText('Morning Offering. Lord, I offer you this day')).toBeTruthy();
  });

  it('labels the add button', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Add prayer'));

    expect(mockPush).toHaveBeenCalledWith('/(modals)/prayer-detail');
  });
});

describe('the favourite toggle', () => {
  it('conveys whether the prayer is favourited', async () => {
    await renderScreen();

    expect(screen.getByLabelText('Favorite Morning Offering')).not.toBeChecked();
    expect(screen.getByLabelText('Favorite Rosary')).toBeChecked();
  });

  it('updates optimistically', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Favorite Morning Offering'));

    expect(screen.getByLabelText('Favorite Morning Offering')).toBeChecked();
    await waitFor(() =>
      expect(mockUpdateUserPrayer).toHaveBeenCalledWith('p1', { isFavorite: true })
    );
  });

  it('rolls back when the write fails', async () => {
    mockUpdateUserPrayer.mockRejectedValue(new Error('offline'));
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Favorite Morning Offering'));

    await waitFor(() =>
      expect(screen.getByLabelText('Favorite Morning Offering')).not.toBeChecked()
    );
  });
});

describe('deleting a prayer', () => {
  it('is reachable from a visible button, with no long-press needed', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Delete Morning Offering'));

    expect(Alert.alert).toHaveBeenCalledWith(
      'Delete Prayer',
      expect.stringContaining('Morning Offering'),
      expect.any(Array)
    );
  });

  it('only deletes once the confirmation is accepted', async () => {
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Delete Morning Offering'));
    expect(mockDeleteUserPrayer).not.toHaveBeenCalled();

    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as {
      text: string;
      onPress?: () => void;
    }[];
    const confirm = buttons.find((button) => button.text === 'Delete');
    await act(async () => {
      confirm?.onPress?.();
    });

    expect(mockDeleteUserPrayer).toHaveBeenCalledWith('p1');
    expect(screen.queryByText('Morning Offering')).toBeNull();
  });

  it('puts the prayer back when the delete fails', async () => {
    mockDeleteUserPrayer.mockRejectedValue(new Error('offline'));
    await renderScreen();

    fireEvent.press(screen.getByLabelText('Delete Morning Offering'));
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as {
      text: string;
      onPress?: () => void;
    }[];
    await act(async () => {
      buttons.find((button) => button.text === 'Delete')?.onPress?.();
    });

    await waitFor(() => expect(screen.getByText('Morning Offering')).toBeTruthy());
  });
});

describe('search', () => {
  it('narrows the list by title', async () => {
    await renderScreen();

    fireEvent.changeText(screen.getByLabelText('Search prayers'), 'rosary');

    expect(screen.getByText('Rosary')).toBeTruthy();
    expect(screen.queryByText('Morning Offering')).toBeNull();
  });

  it('narrows the list by body text the card does not even show', async () => {
    await renderScreen();

    fireEvent.changeText(screen.getByLabelText('Search prayers'), 'sufferings');

    expect(screen.getByText('Morning Offering')).toBeTruthy();
    expect(screen.queryByText('Rosary')).toBeNull();
  });

  it('says so when nothing matches, and offers a way back', async () => {
    await renderScreen();

    fireEvent.changeText(screen.getByLabelText('Search prayers'), 'vespers');

    expect(screen.getByText('No prayers match "vespers"')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Clear search'));

    expect(screen.getByText('Morning Offering')).toBeTruthy();
  });

  it('composes with the Favorites chip rather than replacing it', async () => {
    await renderScreen();

    fireEvent.press(screen.getByText('Favorites'));
    await waitFor(() => expect(mockGetFavoritePrayers).toHaveBeenCalled());

    // "Morning Offering" is not a favourite, so searching for it inside
    // Favorites must find nothing rather than escaping the chip.
    fireEvent.changeText(screen.getByLabelText('Search prayers'), 'morning');
    expect(screen.queryByText('Morning Offering')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Search prayers'), 'rosary');
    expect(screen.getByText('Rosary')).toBeTruthy();
  });
});

describe('the filter chips', () => {
  it('report which one is selected', async () => {
    await renderScreen();

    expect(screen.getByLabelText('Show all prayers')).toBeSelected();
    expect(screen.getByLabelText('Show favorites')).not.toBeSelected();

    fireEvent.press(screen.getByText('Favorites'));

    expect(screen.getByLabelText('Show favorites')).toBeSelected();
    expect(screen.getByLabelText('Show all prayers')).not.toBeSelected();
  });

  it('includes a chip per collection', async () => {
    await renderScreen();

    expect(screen.getByLabelText('Show collection Daily')).toBeTruthy();
  });
});
