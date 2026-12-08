import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { HomeHeader } from '@/components/home/HomeHeader';
import { PrayerFocusCard } from '@/components/home/PrayerFocusCard';
import { RhythmCard } from '@/components/home/RhythmCard';
import { ProtectionCard } from '@/components/home/ProtectionCard';
import { ScriptureChip } from '@/components/home/ScriptureChip';
import { DayTimeline } from '@/components/home/DayTimeline';
import { QuickScheduleSheet } from '@/components/home/QuickScheduleSheet';
import {
  FAB_CLEARANCE,
  FloatingActionButton,
} from '@/components/ui/FloatingActionButton';
import { colors } from '@/constants/colors';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useRefreshUserData } from '@/hooks/useRefreshUserData';
import { countSelectedItems } from '@/services/iosScreenTime';
import {
  buildDayPlan,
  getDailyScripture,
  getFocus,
  getProtectionSummary,
} from '@/lib/home';
import {
  appendScheduleItem,
  removeScheduleItem,
  replaceScheduleItem,
} from '@/lib/quickSchedule';
import { createPrayerScheduleItem } from '@/lib/database';
import { PrayerScheduleItem } from '@/types';

/**
 * A clock that re-renders the screen on an interval.
 *
 * One second while a prayer is running so the live timer moves; a slow tick
 * otherwise, which is enough for a countdown shown in whole minutes.
 */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}

export default function HomeScreen() {
  const router = useRouter();
  const stats = useAppStore((state) => state.stats);
  const todaysPrayers = useAppStore((state) => state.todaysPrayers);
  const settings = useAppStore((state) => state.settings);
  const currentPrayer = useAppStore((state) => state.currentPrayer);
  const appSelection = useAppStore((state) => state.appSelection);
  const dismissIntercept = useAppStore((state) => state.dismissIntercept);
  const refreshAppSelection = useAppStore((state) => state.refreshAppSelection);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const user = useAuthStore((state) => state.user);
  const [isQuickScheduleOpen, setIsQuickScheduleOpen] = useState(false);

  useRefreshUserData();

  // The native App Group is the source of truth for what is paused, and the
  // user can change it from Settings, so re-read it whenever Home is shown.
  useFocusEffect(
    useCallback(() => {
      void refreshAppSelection();
    }, [refreshAppSelection])
  );

  const now = useNow(currentPrayer ? 1000 : 30_000);

  const plan = useMemo(
    () => buildDayPlan(settings.prayerSchedule, todaysPrayers, now),
    [settings.prayerSchedule, todaysPrayers, now]
  );

  const focus = useMemo(() => getFocus(plan, now, currentPrayer), [plan, now, currentPrayer]);

  const protection = useMemo(
    () => getProtectionSummary(todaysPrayers, countSelectedItems(appSelection)),
    [todaysPrayers, appSelection]
  );

  // Keyed to the calendar day so the verse is stable between clock ticks.
  const dayKey = now.toDateString();
  const scripture = useMemo(() => getDailyScripture(new Date(dayKey)), [dayKey]);

  const startPrayer = useCallback(() => {
    // Nothing intercepted the user here — they chose to pray — so clear any
    // stale intercept before opening the prayer entry screen.
    dismissIntercept();
    router.push('/(modals)/intercept');
  }, [dismissIntercept, router]);

  const openSchedule = useCallback(() => {
    router.push('/(modals)/prayer-schedule');
  }, [router]);

  /**
   * Stores a prayer time the quick sheet built, and puts it on this screen.
   *
   * Optimistic, the way the store's own updateSettings and the schedule
   * modal's duration edit are: setting prayerSchedule re-renders the timeline
   * and the focus card at once, and re-runs the reminder sync, so the new
   * prayer is visible and has a reminder before the round trip finishes. The
   * id it arrives with is a local one, so the stored row's id takes its place
   * on success - that is what keeps a later edit or delete in the schedule
   * modal pointed at the right row.
   *
   * Resolves to a sentence on failure instead of throwing: the sheet stays
   * open and says so, rather than closing over a prayer that was never saved.
   */
  const saveQuickPrayerTime = useCallback(
    async (item: PrayerScheduleItem): Promise<string | null> => {
      if (!user?.id) {
        // Should be unreachable - the button that opens the sheet is only
        // rendered for a signed-in account - but the schedule is a per-account
        // table, so there is nowhere to put this prayer without one.
        return 'Sign in to keep a prayer schedule.';
      }

      const before = useAppStore.getState().settings.prayerSchedule;
      await updateSettings({ prayerSchedule: appendScheduleItem(before, item) });

      try {
        const stored = await createPrayerScheduleItem(user.id, {
          name: item.name,
          time: item.time,
          duration: item.duration,
          enabled: item.enabled,
        });

        await updateSettings({
          prayerSchedule: replaceScheduleItem(
            useAppStore.getState().settings.prayerSchedule,
            item.id,
            stored
          ),
        });

        return null;
      } catch (error) {
        console.error('Error adding a prayer time from Home:', error);

        // Take it back off: a prayer time on the timeline that no account holds
        // would come back as missed tomorrow and vanish on the next load.
        await updateSettings({
          prayerSchedule: removeScheduleItem(
            useAppStore.getState().settings.prayerSchedule,
            item.id
          ),
        });

        return 'Could not save this prayer time. Check your connection and try again.';
      }
    },
    [updateSettings, user?.id]
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <HomeHeader fullName={user?.user_metadata?.full_name} today={now} />

        <PrayerFocusCard
          focus={focus}
          onPray={startPrayer}
          onEditSchedule={openSchedule}
          onResume={() => router.push('/(modals)/active-prayer')}
        />

        <RhythmCard
          keptCount={plan.keptCount}
          scheduledCount={plan.scheduledCount}
          currentStreak={stats.currentStreak}
          weeklyPrayers={stats.weeklyPrayers}
          consecutiveGraceDays={stats.consecutiveGraceDays}
          maxConsecutiveGraceDays={settings.maxConsecutiveGraceDays}
          graceDaysEnabled={settings.graceDaysEnabled}
          today={now}
        />

        <ProtectionCard summary={protection} onPress={() => router.push('/(tabs)/settings')} />

        <ScriptureChip scripture={scripture} />

        <DayTimeline
          plan={plan}
          onPrayScheduled={startPrayer}
          onAddPrayerTime={openSchedule}
        />

        <View testID="home-bottom-spacer" style={styles.bottomSpacer} />
      </ScrollView>

      {/*
        The schedule is a per-account table, so with no session there is
        nowhere for a new prayer time to go. Hidden rather than shown and
        refused: a button that opens a sheet which cannot save is worse than
        no button.
      */}
      {user?.id ? (
        <FloatingActionButton
          onPress={() => setIsQuickScheduleOpen(true)}
          accessibilityLabel="Schedule a prayer time"
        />
      ) : null}

      <QuickScheduleSheet
        isVisible={isQuickScheduleOpen}
        schedule={settings.prayerSchedule}
        onSave={saveQuickPrayerTime}
        onClose={() => setIsQuickScheduleOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
  },
  bottomSpacer: {
    // Derived from the floating button's own geometry so it cannot cover the
    // last row of the day timeline.
    height: FAB_CLEARANCE,
  },
});
