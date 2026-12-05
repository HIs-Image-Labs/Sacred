/**
 * Tests for the onboarding gate.
 *
 * Onboarding used to be unreachable: sign-in and sign-up both replaced
 * straight to /(tabs), and the only record of completion was an in-memory
 * zustand flag that reset to false on every launch. A brand new account went
 * from signup to the home tab without ever choosing blocked apps or a prayer
 * frequency, and the value/apps/frequency screens could not be reached at all.
 *
 * The fix moved completion to profiles.onboarding_completed and made the store
 * distinguish "not onboarded" from "not asked yet". These pin that down.
 */

jest.mock('@/config/supabase', () => ({
  supabase: { auth: {}, from: jest.fn() },
}));

jest.mock('@/lib/database', () => ({
  getPrayerSchedule: jest.fn(),
  getOnboardingCompleted: jest.fn(),
  setOnboardingCompleted: jest.fn(),
}));

const USER_ID = 'user-123';

describe('onboarding gate', () => {
  let useAppStore: typeof import('@/store/useAppStore').useAppStore;
  let db: {
    getOnboardingCompleted: jest.Mock;
    setOnboardingCompleted: jest.Mock;
  };

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    db = require('@/lib/database');
    useAppStore = require('@/store/useAppStore').useAppStore;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts out not knowing whether the account has onboarded', () => {
    // The bug: false was treated as "needs onboarding" when it really meant
    // "nobody has asked the server yet".
    const state = useAppStore.getState();
    expect(state.isOnboarded).toBe(false);
    expect(state.onboardingStatus).toBe('unknown');
  });

  it('marks a returning user onboarded from the server flag', async () => {
    db.getOnboardingCompleted.mockResolvedValue(true);

    await useAppStore.getState().hydrateOnboarding(USER_ID);

    expect(db.getOnboardingCompleted).toHaveBeenCalledWith(USER_ID);
    expect(useAppStore.getState().isOnboarded).toBe(true);
    expect(useAppStore.getState().onboardingStatus).toBe('ready');
  });

  it('keeps a brand new account out of tabs until onboarding runs', async () => {
    db.getOnboardingCompleted.mockResolvedValue(false);

    await useAppStore.getState().hydrateOnboarding(USER_ID);

    expect(useAppStore.getState().isOnboarded).toBe(false);
    expect(useAppStore.getState().onboardingStatus).toBe('ready');
  });

  it('still reaches a decision when the flag cannot be read', async () => {
    // Must not leave onboardingStatus at 'loading': the router blocks on it,
    // so a hung fetch would strand the user on a spinner forever.
    db.getOnboardingCompleted.mockRejectedValue(new Error('offline'));

    await useAppStore.getState().hydrateOnboarding(USER_ID);

    expect(useAppStore.getState().onboardingStatus).toBe('ready');
    expect(useAppStore.getState().isOnboarded).toBe(false);
  });

  it('persists completion so the next launch skips onboarding', async () => {
    db.setOnboardingCompleted.mockResolvedValue(undefined);

    await useAppStore.getState().completeOnboarding(USER_ID);

    expect(db.setOnboardingCompleted).toHaveBeenCalledWith(USER_ID);
    expect(useAppStore.getState().isOnboarded).toBe(true);
    expect(useAppStore.getState().onboardingStatus).toBe('ready');
  });

  it('does not re-run onboarding when persisting completion fails', async () => {
    db.setOnboardingCompleted.mockRejectedValue(new Error('offline'));

    await useAppStore.getState().completeOnboarding(USER_ID);

    // Local flag stays set: a failed write retries next launch rather than
    // sending the user back through the whole flow.
    expect(useAppStore.getState().isOnboarded).toBe(true);
  });

  it('completes locally when there is no user id to write against', async () => {
    await useAppStore.getState().completeOnboarding(undefined);

    expect(db.setOnboardingCompleted).not.toHaveBeenCalled();
    expect(useAppStore.getState().isOnboarded).toBe(true);
  });
});
