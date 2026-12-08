/**
 * The two prayer-library editors: that neither traps a signed-out user behind a
 * spinner, that closing the prayer editor cannot silently throw away typed
 * work, and that the collections editor refuses a name it cannot display
 * unambiguously.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockParams: { prayerId?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => mockParams,
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
jest.mock('@/store/useAuthStore', () => ({
  useAuthStore: (selector?: (state: unknown) => unknown) =>
    selector ? selector(mockAuth) : mockAuth,
}));

const mockGetUserPrayerById = jest.fn();
const mockGetPrayerCollections = jest.fn();
const mockCreateUserPrayer = jest.fn();
const mockUpdateUserPrayer = jest.fn();
const mockDeleteUserPrayer = jest.fn();
const mockCreatePrayerCollection = jest.fn();
const mockUpdatePrayerCollection = jest.fn();
const mockDeletePrayerCollection = jest.fn();

jest.mock('@/lib/database', () => ({
  getUserPrayerById: (...args: unknown[]) => mockGetUserPrayerById(...args),
  getPrayerCollections: (...args: unknown[]) => mockGetPrayerCollections(...args),
  createUserPrayer: (...args: unknown[]) => mockCreateUserPrayer(...args),
  updateUserPrayer: (...args: unknown[]) => mockUpdateUserPrayer(...args),
  deleteUserPrayer: (...args: unknown[]) => mockDeleteUserPrayer(...args),
  createPrayerCollection: (...args: unknown[]) => mockCreatePrayerCollection(...args),
  updatePrayerCollection: (...args: unknown[]) => mockUpdatePrayerCollection(...args),
  deletePrayerCollection: (...args: unknown[]) => mockDeletePrayerCollection(...args),
}));

import PrayerDetailScreen from '@/app/(modals)/prayer-detail';
import CollectionDetailScreen from '@/app/(modals)/collection-detail';

const SAVED_PRAYER = {
  id: 'p1',
  title: 'Morning Offering',
  excerpt: 'Lord, I offer you this day',
  fullText: 'All my prayers, works, joys and sufferings.',
  collectionId: 'c1',
  isFavorite: false,
  sortOrder: 1,
  createdAt: new Date(2026, 11, 7),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.user = { id: 'user-1' };
  delete mockParams.prayerId;
  mockGetUserPrayerById.mockResolvedValue(SAVED_PRAYER);
  mockGetPrayerCollections.mockResolvedValue([
    { id: 'c1', name: 'Morning', color: 'amber', sortOrder: 1 },
    { id: 'c2', name: 'Evening', color: 'purple', sortOrder: 2 },
  ]);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** The buttons handed to the most recent Alert.alert call. */
function alertButtons(callIndex = 0) {
  return ((Alert.alert as jest.Mock).mock.calls[callIndex][2] ?? []) as {
    text: string;
    onPress?: () => void;
  }[];
}

describe('the prayer editor', () => {
  it('loads the prayer being edited into the form', async () => {
    mockParams.prayerId = 'p1';
    render(<PrayerDetailScreen />);

    await waitFor(() => expect(screen.getByDisplayValue('Morning Offering')).toBeTruthy());
  });

  it('does not strand a signed-out user behind the spinner', async () => {
    mockAuth.user = null;
    mockParams.prayerId = 'p1';

    render(<PrayerDetailScreen />);

    // The loading view has no close button, so hanging there is a dead end.
    await waitFor(() => expect(screen.getByLabelText('Close')).toBeTruthy());
    expect(screen.getByText('Sign in to edit your prayers')).toBeTruthy();
    expect(mockGetUserPrayerById).not.toHaveBeenCalled();
  });

  it('closes straight away when nothing has been typed', async () => {
    mockParams.prayerId = 'p1';
    render(<PrayerDetailScreen />);
    await waitFor(() => expect(screen.getByDisplayValue('Morning Offering')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('Close'));

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  it('asks before throwing away unsaved edits', async () => {
    mockParams.prayerId = 'p1';
    render(<PrayerDetailScreen />);
    await waitFor(() => expect(screen.getByDisplayValue('Morning Offering')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Prayer title'), 'Morning Offering, revised');
    fireEvent.press(screen.getByLabelText('Close'));

    expect(mockBack).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Discard changes?',
      expect.any(String),
      expect.any(Array)
    );

    act(() => {
      alertButtons().find((button) => button.text === 'Discard')?.onPress?.();
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('asks before throwing away a prayer that was never saved', async () => {
    render(<PrayerDetailScreen />);
    await waitFor(() => expect(screen.getByLabelText('Prayer title')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Prayer title'), 'Vespers');
    fireEvent.press(screen.getByLabelText('Close'));

    expect(mockBack).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Discard changes?',
      expect.any(String),
      expect.any(Array)
    );
  });

  it('still confirms before deleting', async () => {
    mockParams.prayerId = 'p1';
    render(<PrayerDetailScreen />);
    await waitFor(() => expect(screen.getByDisplayValue('Morning Offering')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('Delete prayer'));

    expect(Alert.alert).toHaveBeenCalledWith(
      'Delete Prayer',
      expect.stringContaining('cannot be undone'),
      expect.any(Array)
    );
    expect(mockDeleteUserPrayer).not.toHaveBeenCalled();
  });
});

describe('the collections editor', () => {
  it('lists the collections the account has', async () => {
    render(<CollectionDetailScreen />);

    await waitFor(() => expect(screen.getByText('Morning')).toBeTruthy());
  });

  it('does not strand a signed-out user behind the spinner', async () => {
    mockAuth.user = null;

    render(<CollectionDetailScreen />);

    await waitFor(() => expect(screen.getByText('Sign in to manage collections')).toBeTruthy());
    expect(mockGetPrayerCollections).not.toHaveBeenCalled();
  });

  it('refuses a name another collection already uses', async () => {
    render(<CollectionDetailScreen />);
    await waitFor(() => expect(screen.getByText('Morning')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('New collection'));
    fireEvent.changeText(screen.getByLabelText('Collection name'), 'morning');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Save collection'));
    });

    expect(mockCreatePrayerCollection).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Name already used', expect.stringContaining('Morning'));
  });

  it('still saves a name that is only used by the collection being edited', async () => {
    mockUpdatePrayerCollection.mockResolvedValue(undefined);
    render(<CollectionDetailScreen />);
    await waitFor(() => expect(screen.getByText('Morning')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('Edit collection Morning'));
    fireEvent.changeText(screen.getByLabelText('Collection name'), 'Morning');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Save collection'));
    });

    expect(mockUpdatePrayerCollection).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ name: 'Morning' })
    );
  });

  it('still confirms before deleting a collection', async () => {
    render(<CollectionDetailScreen />);
    await waitFor(() => expect(screen.getByText('Morning')).toBeTruthy());

    fireEvent.press(screen.getByLabelText('Delete collection Morning'));

    expect(Alert.alert).toHaveBeenCalledWith(
      'Delete Collection',
      expect.stringContaining('Morning'),
      expect.any(Array)
    );
    expect(mockDeletePrayerCollection).not.toHaveBeenCalled();
  });
});
