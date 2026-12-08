import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { colors } from '@/constants/colors';
import { mondayFirstIndex } from '@/lib/home';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface RhythmCardProps {
  keptCount: number;
  scheduledCount: number;
  currentStreak: number;
  /** Prayer counts for this week, Monday first. */
  weeklyPrayers: number[];
  consecutiveGraceDays: number;
  maxConsecutiveGraceDays: number;
  graceDaysEnabled: boolean;
  today?: Date;
}

export function RhythmCard({
  keptCount,
  scheduledCount,
  currentStreak,
  weeklyPrayers,
  consecutiveGraceDays,
  maxConsecutiveGraceDays,
  graceDaysEnabled,
  today = new Date(),
}: RhythmCardProps) {
  const progress = scheduledCount > 0 ? Math.min(keptCount / scheduledCount, 1) : 0;
  const todayIndex = mondayFirstIndex(today);
  const showGrace = graceDaysEnabled && consecutiveGraceDays > 0;
  const streakAtRisk =
    graceDaysEnabled && consecutiveGraceDays >= maxConsecutiveGraceDays && keptCount === 0;

  const progressLabel =
    scheduledCount > 0
      ? `${keptCount} of ${scheduledCount} scheduled prayers kept today`
      : 'No prayers scheduled today';

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View accessible accessibilityLabel={progressLabel}>
          <ProgressRing progress={progress} size={96} strokeWidth={8}>
            <View style={styles.ringCenter}>
              <Text style={styles.ringNumber}>{keptCount}</Text>
              <Text style={styles.ringTotal}>of {scheduledCount}</Text>
            </View>
          </ProgressRing>
        </View>

        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>KEPT TODAY</Text>
          <Text style={styles.summaryValue}>
            {scheduledCount > 0
              ? `${keptCount} of ${scheduledCount} prayers`
              : 'Nothing scheduled'}
          </Text>

          <View style={styles.streakRow}>
            <Ionicons name="flame" size={16} color={colors.accent.amber} />
            <Text style={styles.streakText}>
              {currentStreak} day{currentStreak === 1 ? '' : 's'} in a row
            </Text>
          </View>

          {showGrace && (
            <View style={styles.graceBadge}>
              <Text style={styles.graceText}>
                Grace day {consecutiveGraceDays}/{maxConsecutiveGraceDays}
              </Text>
            </View>
          )}
        </View>
      </View>

      {streakAtRisk && (
        <Text style={styles.riskText}>Pray today to keep your streak.</Text>
      )}

      <View style={styles.divider} />

      <View style={styles.week} accessibilityRole="summary" accessibilityLabel="This week's prayer days">
        {DAY_LABELS.map((label, index) => {
          const count = weeklyPrayers[index] ?? 0;
          const isToday = index === todayIndex;
          const hasPrayed = count > 0;

          return (
            <View key={`${label}-${index}`} style={styles.dayColumn}>
              <View
                style={[
                  styles.dot,
                  hasPrayed && styles.dotFilled,
                  isToday && styles.dotToday,
                  isToday && hasPrayed && styles.dotTodayFilled,
                ]}
              />
              <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>{label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  ringCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.text.primary,
    lineHeight: 32,
  },
  ringTotal: {
    fontSize: 11,
    color: colors.text.secondary,
  },
  summary: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: colors.text.tertiary,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 10,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakText: {
    fontSize: 14,
    color: colors.text.secondary,
    fontWeight: '500',
  },
  graceBadge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(217,119,6,0.14)',
  },
  graceText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.accent.amber,
  },
  riskText: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '500',
    color: colors.accent.amber,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: 18,
  },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayColumn: {
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.border,
  },
  dotFilled: {
    backgroundColor: colors.accent.primary,
  },
  dotToday: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.accent.primary,
    backgroundColor: 'transparent',
  },
  dotTodayFilled: {
    backgroundColor: colors.accent.primary,
  },
  dayLabel: {
    fontSize: 11,
    color: colors.text.tertiary,
  },
  dayLabelToday: {
    color: colors.text.primary,
    fontWeight: '700',
  },
});
