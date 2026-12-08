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
  const user = useAuthStore((state) => state.user);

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

        <View style={styles.bottomSpacer} />
      </ScrollView>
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
    height: 32,
  },
});
