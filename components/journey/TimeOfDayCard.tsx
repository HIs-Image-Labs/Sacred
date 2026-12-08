import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants/colors';
import { TimeOfDayBreakdown, describeTimeOfDay } from '@/lib/journey';

interface TimeOfDayCardProps {
  breakdown: TimeOfDayBreakdown;
}

/**
 * When during the day this person actually prays.
 *
 * Bars are a share of the user's own prayers, so a part of the day they never
 * pray in is drawn at zero width — the row still names the span, which says
 * "never here" without drawing a value that is not there.
 */
export function TimeOfDayCard({ breakdown }: TimeOfDayCardProps) {
  return (
    <View
      style={styles.card}
      accessible
      accessibilityRole="image"
      accessibilityLabel={describeTimeOfDay(breakdown)}
    >
      <View style={styles.header}>
        <Text style={styles.headerLabel}>WHEN YOU PRAY</Text>
        {breakdown.peak && (
          <Text style={styles.headerValue}>Mostly {breakdown.peak.label.toLowerCase()}</Text>
        )}
      </View>

      {breakdown.buckets.map((bucket) => (
        <View key={bucket.key} style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowLabel}>{bucket.label}</Text>
            <Text style={styles.rowRange}>{bucket.range}</Text>
          </View>

          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                // Rounded for display only; the width itself is the true share.
                { width: `${Math.round(bucket.share * 100)}%` },
              ]}
            />
          </View>

          <Text style={styles.rowCount}>{bucket.count}</Text>
        </View>
      ))}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 16,
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: colors.text.tertiary,
  },
  headerValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  rowText: {
    width: 96,
  },
  rowLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.text.primary,
  },
  rowRange: {
    fontSize: 11,
    color: colors.text.tertiary,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent.primary,
  },
  rowCount: {
    width: 22,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.secondary,
  },
});
