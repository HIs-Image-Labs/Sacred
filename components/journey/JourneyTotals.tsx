import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants/colors';
import { formatTotalTime } from '@/lib/journey';

interface JourneyTotalsProps {
  totalPrayers: number;
  totalMinutes: number;
  /**
   * The streak to beat. Read from `stats.bestStreak`, which is the field both
   * the prayer RPC and the store keep raising; `longestStreak` is a mirror of
   * it that can fall behind.
   */
  bestStreak: number;
}

/** Lifetime totals. Today's rhythm belongs to Home, so none of it is here. */
export function JourneyTotals({ totalPrayers, totalMinutes, bestStreak }: JourneyTotalsProps) {
  return (
    <View style={styles.card}>
      <Stat value={String(totalPrayers)} label="prayers in all" />
      <View style={styles.divider} />
      <Stat value={formatTotalTime(totalMinutes)} label="with God" />
      <View style={styles.divider} />
      <Stat value={String(bestStreak)} label={bestStreak === 1 ? 'day best streak' : 'days best streak'} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 18,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: 2,
  },
  label: {
    fontSize: 11,
    color: colors.text.tertiary,
    textAlign: 'center',
  },
  divider: {
    width: 1,
    height: 32,
    backgroundColor: colors.borderSubtle,
  },
});
