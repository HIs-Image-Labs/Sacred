import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { HeatMap } from '@/components/journey/HeatMap';
import { TimeOfDayCard } from '@/components/journey/TimeOfDayCard';
import { AchievementGrid } from '@/components/journey/AchievementGrid';
import { JourneyTotals } from '@/components/journey/JourneyTotals';
import { JourneyEmptyState } from '@/components/journey/JourneyEmptyState';
import { HistoryNotice } from '@/components/journey/HistoryNotice';
import { colors } from '@/constants/colors';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useRefreshUserData } from '@/hooks/useRefreshUserData';
import { getPrayerSessionsSince } from '@/lib/database';
import { PrayerSession } from '@/types';
import {
  HEAT_MAP_WEEKS,
  buildHeatCalendar,
  buildTimeOfDay,
  computeAchievements,
  historyWindowStart,
} from '@/lib/journey';

type HistoryState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The Journey tab: history and depth.
 *
 * Home owns today — what to pray next, today's ring, this week's dots — so
 * none of that is repeated here. This screen reads a real window of past
 * sessions, because the seven numbers in `stats.weeklyPrayers` cannot say
 * anything about a month ago or about the hour of the day someone prays.
 */
export default function JourneyScreen() {
  const router = useRouter();
  const stats = useAppStore((state) => state.stats);
  const userId = useAuthStore((state) => state.user?.id);

  useRefreshUserData();

  const [history, setHistory] = useState<PrayerSession[]>([]);
  const [historyState, setHistoryState] = useState<HistoryState>('idle');

  // One timestamp per mount: the grid and the query have to agree on where the
  // window starts, and a clock that moved between them would shift the grid.
  const today = useMemo(() => new Date(), []);

  useFocusEffect(
    useCallback(() => {
      // Signed out, there is no history to read and nothing to invent.
      if (!userId) {
        setHistory([]);
        setHistoryState('ready');
        return;
      }

      let active = true;
      setHistoryState('loading');

      getPrayerSessionsSince(userId, historyWindowStart(new Date(), HEAT_MAP_WEEKS))
        .then((sessions) => {
          if (!active) return;
          setHistory(sessions);
          setHistoryState('ready');
        })
        .catch((error) => {
          console.warn('Could not read prayer history:', error);
          if (!active) return;
          setHistory([]);
          setHistoryState('error');
        });

      // The screen can be left before the query lands; dropping the result
      // keeps it from writing into an unmounted screen.
      return () => {
        active = false;
      };
    }, [userId])
  );

  const calendar = useMemo(
    () => buildHeatCalendar(history, today, HEAT_MAP_WEEKS),
    [history, today]
  );
  const timeOfDay = useMemo(() => buildTimeOfDay(history), [history]);
  const achievements = useMemo(
    () =>
      computeAchievements({
        totalPrayers: stats.totalPrayers,
        currentStreak: stats.currentStreak,
        totalMinutes: stats.totalMinutes,
        sessions: history,
      }),
    [stats.totalPrayers, stats.currentStreak, stats.totalMinutes, history]
  );

  const openSchedule = useCallback(() => {
    router.push('/(modals)/prayer-schedule');
  }, [router]);

  // Totals come from the server and history from the session table; either one
  // alone is enough to mean this account has prayed.
  const hasHistory = stats.totalPrayers > 0 || history.length > 0;
  const isFirstRun = !hasHistory && historyState === 'ready';

  const notice =
    historyState === 'error'
      ? 'We could not read your history just now.'
      : historyState === 'idle' || historyState === 'loading'
        ? 'Reading your history…'
        : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Your Journey</Text>

        {isFirstRun ? (
          <>
            <JourneyEmptyState onSetPrayerTimes={openSchedule} />
            <AchievementGrid achievements={achievements} />
          </>
        ) : (
          <>
            <JourneyTotals
              totalPrayers={stats.totalPrayers}
              totalMinutes={stats.totalMinutes}
              // bestStreak, not longestStreak: see JourneyTotals.
              bestStreak={stats.bestStreak}
            />

            {notice ? (
              <HistoryNotice text={notice} />
            ) : (
              <>
                <HeatMap calendar={calendar} />
                <TimeOfDayCard breakdown={timeOfDay} />
              </>
            )}

            <AchievementGrid achievements={achievements} />
          </>
        )}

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
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.text.primary,
    marginTop: 10,
    marginBottom: 20,
  },
  bottomSpacer: {
    height: 100,
  },
});
