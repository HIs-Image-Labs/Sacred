import { create } from 'zustand';
import { BlockedAppSelection, PrayerMode, PrayerSession, UserSettings, UserStats, Scripture, ScriptureReflection } from '@/types';
import { EMPTY_APP_SELECTION, getBlockedAppSelection } from '@/services/iosScreenTime';
import { scriptures } from '@/constants/prayers';
import {
  getPrayerSchedule,
  getOnboardingCompleted,
  setOnboardingCompleted,
  getUserSettings,
  updateUserSettings,
  getUserStats,
  getTodaysPrayerSessions,
  createPrayerSession,
  updateUserStatsAfterPrayer,
} from '@/lib/database';
import {
  mergeLoadedSettings,
  notificationScheduleFor,
  persistableSettings,
  withGraceDayLimits,
} from '@/lib/settings';
import { syncPrayerScheduleItems } from '@/services/notificationService';
import { secondsToStoredMinutes, toMondayFirstWeek } from '@/lib/prayerSession';

/**
 * What the prayer screen knows about a prayer that the store does not.
 *
 * `startedAt` lets a prayer the store never started be completed anyway: a
 * scheduled prayer begins in the lock screen, which has its own session state,
 * so there is no `currentPrayer` to finish.
 */
export interface CompletePrayerOptions {
  startedAt?: Date;
  /** Seconds. The whole app measures a prayer in seconds. */
  durationSeconds?: number;
  mode?: PrayerMode;
  triggeredBy?: string | null;
  tags?: string[];
}

interface AppState {
  // Onboarding
  isOnboarded: boolean;

  /**
   * Tracks whether isOnboarded reflects the server yet.
   *
   * isOnboarded alone is ambiguous on a cold start: false could mean "new user"
   * or "we have not asked yet". Routing on the ambiguous value is what made
   * onboarding unreachable, so the router waits for 'ready' before deciding.
   */
  onboardingStatus: 'unknown' | 'loading' | 'ready';

  // Settings
  settings: UserSettings;

  /**
   * What the user picked in the iOS system app picker. Counts only — iOS never
   * tells the app which apps these are, so there is nothing else to hold.
   */
  appSelection: BlockedAppSelection;
  /** Account whose prayer schedule is in `settings`, once loaded. */
  scheduleLoadedFor: string | null;

  // Stats
  stats: UserStats;
  todaysPrayers: PrayerSession[];

  // Current prayer state
  currentPrayer: PrayerSession | null;
  isInterceptActive: boolean;

  // Scripture & Reflections
  scriptureReflections: ScriptureReflection[];
  favoriteScriptures: Scripture[];
  todaysScripture: Scripture | null;
  weeklyInsight: string | null;

  // Actions
  completeOnboarding: (userId?: string) => Promise<void>;
  hydrateOnboarding: (userId: string) => Promise<void>;
  /**
   * Applies a settings change locally and, when an account is given, stores it.
   *
   * userId is optional so the callers that do their own write - the onboarding
   * frequency screen, and the prayer-schedule modal, which writes to the
   * prayer_schedule table instead - keep their existing local-only behaviour.
   * Rejects when the write fails, after rolling the change back, so the screen
   * can say so rather than leave a value on screen that no longer exists.
   */
  updateSettings: (settings: Partial<UserSettings>, userId?: string) => Promise<void>;
  /** Reads this account's stored settings into the store. */
  loadUserSettings: (userId: string) => Promise<void>;
  setAppSelection: (selection: BlockedAppSelection) => void;
  refreshAppSelection: () => Promise<BlockedAppSelection>;
  startPrayer: (triggeredBy?: string) => void;
  completePrayer: (userId?: string, options?: CompletePrayerOptions) => Promise<boolean>;
  dismissIntercept: () => void;
  /** Reads this account's stats and today's prayers. */
  loadUserData: (userId: string) => Promise<void>;
  /** Drops everything belonging to the signed-out account. */
  resetUserData: () => void;
  loadPrayerSchedule: (userId: string) => Promise<void>;

  // New actions for Phase 2
  startPrayerWithMode: (mode: 'silent' | 'scripture' | 'written', intent?: string, triggeredBy?: string) => void;
  updatePrayerJournal: (journalEntry: string) => void;
  completePrayerWithIntent: (tags?: string[]) => void;
  addScriptureReflection: (scriptureId: string, reflection: string) => void;
  toggleScriptureFavorite: (scripture: Scripture) => void;
  checkStreakWithGraceDays: () => void;
  calculateWeeklyInsight: () => void;
  setTodaysScripture: () => void;
}

const initialSettings: UserSettings = {
  pauseDuration: 120,
  dailyGoal: 5,
  frequency: 'few',
  prayerStyle: 'scripture',
  notificationsEnabled: true,
  graceDaysEnabled: true,
  maxGraceDays: 2,
  maxConsecutiveGraceDays: 1,
  // Filled from the account once it loads.
  prayerSchedule: [],
};

const initialStats: UserStats = {
  currentStreak: 0,
  longestStreak: 0,
  bestStreak: 0,
  totalPrayers: 0,
  totalMinutes: 0,
  weeklyPrayers: [0, 0, 0, 0, 0, 0, 0],
  graceDaysUsed: [],
  consecutiveGraceDays: 0,
};

/**
 * Registers exactly the reminders these settings call for.
 *
 * Goes through syncPrayerScheduleItems rather than cancelling directly so it
 * joins the same serialized queue the root layout's schedule effect uses -
 * two independent cancel-then-schedule passes interleaving is what duplicated
 * reminders before. Failures are logged, not thrown: a scheduler that will not
 * cooperate must not roll back a setting the user successfully saved.
 */
async function syncRemindersFor(settings: UserSettings): Promise<void> {
  try {
    await syncPrayerScheduleItems(notificationScheduleFor(settings));
  } catch (error) {
    console.error('Error syncing prayer reminders:', error);
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  isOnboarded: false,
  onboardingStatus: 'unknown',
  settings: initialSettings,
  appSelection: EMPTY_APP_SELECTION,
  scheduleLoadedFor: null,
  stats: initialStats,
  todaysPrayers: [],
  currentPrayer: null,
  isInterceptActive: false,

  // Scripture & Reflections
  scriptureReflections: [],
  favoriteScriptures: [],
  todaysScripture: scriptures[0], // Start with first scripture
  weeklyInsight: null,

  /**
   * Reads this account's onboarding flag from the server into the store.
   *
   * Always lands on 'ready', success or failure, so a network error cannot
   * leave the router waiting on a spinner forever.
   */
  hydrateOnboarding: async (userId: string) => {
    set({ onboardingStatus: 'loading' });

    try {
      const completed = await getOnboardingCompleted(userId);
      set({ isOnboarded: completed, onboardingStatus: 'ready' });
    } catch (error) {
      console.error('Error loading onboarding state:', error);
      // Send the user to onboarding rather than into a half-configured app.
      // Finishing it is idempotent, so a false negative costs a few taps;
      // a false positive would strand them in tabs with nothing set up.
      set({ isOnboarded: false, onboardingStatus: 'ready' });
    }
  },

  completeOnboarding: async (userId?: string) => {
    // Flip locally first so the router moves on even if the write is slow.
    set({ isOnboarded: true, onboardingStatus: 'ready' });

    if (!userId) {
      console.warn('completeOnboarding called without a userId - not persisted');
      return;
    }

    try {
      await setOnboardingCompleted(userId);
    } catch (error) {
      // Leave the local flag set: forcing the user back through onboarding
      // because of one failed write is worse than retrying on next launch.
      console.error('Error persisting onboarding completion:', error);
    }
  },

  updateSettings: async (newSettings, userId) => {
    const previous = get().settings;
    const next = withGraceDayLimits({ ...previous, ...newSettings });

    // Optimistic: the row shows the new value immediately, as the
    // prayer-schedule modal's handleDurationChange does, and is put back if
    // the write fails.
    set({ settings: next });

    // Reminders are registered with the OS, not derived from state on render,
    // so switching them off has to reach the scheduler. Only a change that can
    // alter which reminders exist triggers a resync - every settings change
    // running a cancel-then-schedule pass would drop reminders for a second
    // each time the user nudged an unrelated picker.
    const remindersAffected =
      newSettings.notificationsEnabled !== undefined ||
      newSettings.prayerSchedule !== undefined;
    if (remindersAffected) {
      await syncRemindersFor(next);
    }

    const patch = persistableSettings(newSettings);
    if (!userId || !patch) {
      // No account, or a change that lives in another table: nothing to write.
      return;
    }

    try {
      await updateUserSettings(userId, patch);
    } catch (error) {
      console.error('Error saving settings:', error);
      set({ settings: previous });
      if (remindersAffected) {
        await syncRemindersFor(previous);
      }
      throw error;
    }
  },

  /**
   * Hydrates the stored settings so a preference set on another launch, or
   * another device, is in force before the user opens Settings. Failure is
   * swallowed on purpose: the in-memory defaults are usable, and a settings
   * read that cannot complete must not stop the app from starting.
   */
  loadUserSettings: async (userId: string) => {
    try {
      const stored = await getUserSettings(userId);
      const next = mergeLoadedSettings(get().settings, stored);
      set({ settings: next });

      await syncRemindersFor(next);
    } catch (error) {
      console.error('Error loading user settings:', error);
    }
  },

  setAppSelection: (selection) => set({ appSelection: selection }),

  /**
   * Re-reads the selection from the native layer. The native App Group is the
   * source of truth — the user can also change the selection from the picker
   * while a different screen is mounted, so screens pull rather than assume.
   */
  refreshAppSelection: async () => {
    const selection = await getBlockedAppSelection();
    set({ appSelection: selection });
    return selection;
  },

  startPrayer: (triggeredBy) => {
    const newPrayer: PrayerSession = {
      id: Date.now().toString(),
      startedAt: new Date(),
      completedAt: null,
      duration: 0,
      triggeredBy: triggeredBy || null,
      completed: false,
    };
    set({ currentPrayer: newPrayer, isInterceptActive: false });
  },

  /**
   * Finishes a prayer: locally first, then to the account.
   *
   * Returns whether the prayer reached Supabase, so the screen can decide
   * between the celebration and its "could not save" state. The local update
   * happens either way — the prayer happened, and losing it from today's list
   * because the network was down would be the app lying to the user.
   *
   * Durations are seconds throughout; lib/database.ts converts to the stored
   * minutes once, at the write.
   */
  completePrayer: async (userId, options) => {
    const { currentPrayer, todaysPrayers, stats } = get();

    const startedAt = currentPrayer?.startedAt ?? options?.startedAt;
    if (!startedAt) return false;

    const completedAt = new Date();
    const durationSeconds =
      options?.durationSeconds ??
      Math.max(0, Math.floor((completedAt.getTime() - startedAt.getTime()) / 1000));

    const completedPrayer: PrayerSession = {
      ...currentPrayer,
      id: currentPrayer?.id ?? completedAt.getTime().toString(),
      startedAt,
      completedAt,
      completed: true,
      duration: durationSeconds,
      triggeredBy: options?.triggeredBy ?? currentPrayer?.triggeredBy ?? null,
      mode: options?.mode ?? currentPrayer?.mode,
      tags: options?.tags ?? currentPrayer?.tags,
    };

    set({
      currentPrayer: null,
      todaysPrayers: [...todaysPrayers, completedPrayer],
      stats: {
        ...stats,
        totalPrayers: stats.totalPrayers + 1,
        // Mirrors how the stored minutes are counted, so the optimistic total
        // matches what the server will come back with.
        totalMinutes: stats.totalMinutes + secondsToStoredMinutes(durationSeconds),
      },
    });

    if (!userId) return false;

    try {
      await createPrayerSession(userId, completedPrayer);

      // The RPC recomputes the streak server-side and hands the new stats back,
      // so the celebration screen can show a streak that already counts this
      // prayer. Recomputing it locally was what left it a day behind.
      const refreshed = await updateUserStatsAfterPrayer(userId, durationSeconds, completedAt);
      if (refreshed) {
        set({ stats: { ...refreshed, weeklyPrayers: toMondayFirstWeek(refreshed.weeklyPrayers) } });
      }

      return true;
    } catch (error) {
      console.error('Error saving prayer session:', error);
      return false;
    }
  },

  /**
   * The user backed out of the prayer flow.
   *
   * Also drops any prayer in progress: a prayer the user walked away from must
   * not sit in `currentPrayer` forever, or Home keeps offering to resume a
   * session that ended hours ago.
   *
   * There is no matching `triggerIntercept`. iOS hands back opaque
   * FamilyControls tokens, so the app can never learn which app was blocked,
   * and nothing could ever fill in an intercepted app to dismiss.
   */
  dismissIntercept: () => set({
    isInterceptActive: false,
    currentPrayer: null,
  }),

  // New Phase 2 actions
  startPrayerWithMode: (mode, intent, triggeredBy) => {
    const newPrayer: PrayerSession = {
      id: Date.now().toString(),
      startedAt: new Date(),
      completedAt: null,
      duration: 0,
      triggeredBy: triggeredBy || null,
      completed: false,
      mode,
      intent,
    };
    set({ currentPrayer: newPrayer, isInterceptActive: false });
  },

  updatePrayerJournal: (journalEntry) => {
    const { currentPrayer } = get();
    if (currentPrayer) {
      set({
        currentPrayer: {
          ...currentPrayer,
          journalEntry,
        },
      });
    }
  },

  completePrayerWithIntent: (tags) => {
    const { currentPrayer, todaysPrayers, stats } = get();
    if (currentPrayer) {
      const completedPrayer: PrayerSession = {
        ...currentPrayer,
        completedAt: new Date(),
        completed: true,
        duration: Math.floor((Date.now() - currentPrayer.startedAt.getTime()) / 1000),
        tags,
      };

      set({
        currentPrayer: null,
        todaysPrayers: [...todaysPrayers, completedPrayer],
        stats: {
          ...stats,
          totalPrayers: stats.totalPrayers + 1,
          totalMinutes: stats.totalMinutes + secondsToStoredMinutes(completedPrayer.duration),
        },
      });

      // Check streak and calculate weekly insight
      get().checkStreakWithGraceDays();
      get().calculateWeeklyInsight();
    }
  },

  addScriptureReflection: (scriptureId, reflection) => {
    const { scriptureReflections } = get();
    const scripture = scriptures.find(s => s.id === scriptureId);

    if (scripture) {
      const newReflection: ScriptureReflection = {
        id: Date.now().toString(),
        scriptureId,
        text: scripture.text,
        reference: scripture.reference,
        reflection,
        createdAt: new Date(),
        isFavorite: false,
      };

      set({
        scriptureReflections: [...scriptureReflections, newReflection],
      });
    }
  },

  toggleScriptureFavorite: (scripture) => {
    const { favoriteScriptures } = get();
    const isAlreadyFavorite = favoriteScriptures.some(s => s.id === scripture.id);

    if (isAlreadyFavorite) {
      set({
        favoriteScriptures: favoriteScriptures.filter(s => s.id !== scripture.id),
      });
    } else {
      set({
        favoriteScriptures: [...favoriteScriptures, scripture],
      });
    }
  },

  checkStreakWithGraceDays: () => {
    const { stats, settings, todaysPrayers } = get();
    const today = new Date().setHours(0, 0, 0, 0);

    // Get the last completed prayer
    const completedPrayers = todaysPrayers.filter(p => p.completed);
    if (completedPrayers.length === 0) return;

    const lastPrayer = completedPrayers[completedPrayers.length - 1];
    const lastPrayerDate = new Date(lastPrayer.startedAt).setHours(0, 0, 0, 0);

    const daysSinceLastPrayer = Math.floor((today - lastPrayerDate) / (1000 * 60 * 60 * 24));

    let newStats = { ...stats };

    if (daysSinceLastPrayer === 0) {
      // Prayed today, continue or start streak
      newStats.currentStreak = stats.currentStreak + 1;
      newStats.consecutiveGraceDays = 0;

      // Update best streak if current is higher
      if (newStats.currentStreak > newStats.bestStreak) {
        newStats.bestStreak = newStats.currentStreak;
        newStats.longestStreak = newStats.currentStreak;
      }
    } else if (daysSinceLastPrayer === 1 && settings.graceDaysEnabled) {
      // Missed yesterday, check grace day availability
      const newConsecutive = stats.consecutiveGraceDays + 1;

      if (newConsecutive <= settings.maxConsecutiveGraceDays) {
        // Streak continues with grace day
        newStats.consecutiveGraceDays = newConsecutive;
        newStats.graceDaysUsed = [...stats.graceDaysUsed, new Date()];
      } else {
        // Exceeded consecutive limit, reset streak
        newStats.currentStreak = 0;
        newStats.consecutiveGraceDays = 0;
      }
    } else if (daysSinceLastPrayer > 1) {
      // Missed multiple days, reset streak
      newStats.currentStreak = 0;
      newStats.consecutiveGraceDays = 0;
    }

    set({ stats: newStats });
  },

  calculateWeeklyInsight: () => {
    const { todaysPrayers } = get();
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const weekPrayers = todaysPrayers.filter(
      p => new Date(p.startedAt) >= oneWeekAgo && p.completed
    );

    if (weekPrayers.length === 0) {
      set({ weeklyInsight: null });
      return;
    }

    // Analyze patterns
    const morningPrayers = weekPrayers.filter(
      p => new Date(p.startedAt).getHours() < 12
    );

    const tagCounts: Record<string, number> = {};
    weekPrayers.forEach(p => {
      p.tags?.forEach(tag => {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      });
    });

    const topTag = Object.keys(tagCounts).length > 0
      ? Object.keys(tagCounts).reduce((a, b) => tagCounts[a] > tagCounts[b] ? a : b)
      : null;

    let insight = '';
    if (morningPrayers.length > weekPrayers.length * 0.6) {
      insight = 'You pray most during mornings this week';
    } else if (topTag) {
      insight = `This week you focused on ${topTag}`;
    } else {
      insight = `You prayed ${weekPrayers.length} times this week`;
    }

    set({ weeklyInsight: insight });
  },

  setTodaysScripture: () => {
    // Rotate through scriptures based on day of year
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
    const scriptureIndex = dayOfYear % scriptures.length;
    set({ todaysScripture: scriptures[scriptureIndex] });
  },

  loadUserData: async (userId) => {
    try {
      const [stats, sessions] = await Promise.all([
        getUserStats(userId),
        getTodaysPrayerSessions(userId),
      ]);
      set({
        // The database counts the week from Sunday; the chart starts Monday.
        stats: { ...stats, weeklyPrayers: toMondayFirstWeek(stats.weeklyPrayers) },
        // Durations arrive in seconds already — lib/database.ts converts the
        // stored minutes once, on the way out. Scaling again here was the
        // second conversion that made a session's length depend on its route.
        todaysPrayers: [...sessions].reverse(),
      });
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  },

  resetUserData: () => set({
    settings: initialSettings,
    appSelection: EMPTY_APP_SELECTION,
    scheduleLoadedFor: null,
    stats: initialStats,
    todaysPrayers: [],
    currentPrayer: null,
    isInterceptActive: false,
    scriptureReflections: [],
    favoriteScriptures: [],
    weeklyInsight: null,
  }),

  loadPrayerSchedule: async (userId: string) => {
    try {
      const schedule = await getPrayerSchedule(userId);

      // Update settings with loaded schedule
      set((state) => ({
        settings: {
          ...state.settings,
          prayerSchedule: schedule,
        },
        scheduleLoadedFor: userId,
      }));

      // Notification scheduling is not done here: setting prayerSchedule above
      // re-runs the sync effect in app/_layout.tsx, which owns scheduling and
      // gates it on notification permission. Syncing here as well ran the whole
      // cancel-then-schedule pass a second time on every load.
      console.log('Prayer schedule loaded');
    } catch (error) {
      console.error('Error loading prayer schedule:', error);
      // Keep using local settings on error
    }

    // Hydrated from here because this is the one settings load the root layout
    // already runs on sign-in, and it runs after the schedule is in place -
    // which is what the reminder preference has to be applied against.
    await get().loadUserSettings(userId);
  },
}));
