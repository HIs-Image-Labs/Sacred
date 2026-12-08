import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { PrayerSession } from '@/types';
import { DayPlan, ScheduledPrayer, formatClock, minutesSinceMidnight } from '@/lib/home';

interface DayTimelineProps {
  plan: DayPlan;
  /** Pray a scheduled prayer that has not happened yet. */
  onPrayScheduled: (prayer: ScheduledPrayer) => void;
  onAddPrayerTime: () => void;
}

type Row =
  | { key: string; kind: 'scheduled'; minutes: number; prayer: ScheduledPrayer }
  | { key: string; kind: 'session'; minutes: number; session: PrayerSession };

function buildRows(plan: DayPlan): Row[] {
  const scheduled: Row[] = plan.scheduled.map((prayer) => ({
    key: `scheduled-${prayer.item.id}`,
    kind: 'scheduled',
    minutes: prayer.minutes,
    prayer,
  }));

  const sessions: Row[] = plan.unscheduled.map((session) => ({
    key: `session-${session.id}`,
    kind: 'session',
    minutes: minutesSinceMidnight(session.startedAt),
    session,
  }));

  return [...scheduled, ...sessions].sort((a, b) => a.minutes - b.minutes);
}

const STATUS_STYLE = {
  kept: { icon: 'checkmark' as const, color: colors.accent.primary, fill: true },
  missed: { icon: 'close' as const, color: colors.accent.amber, fill: false },
  upcoming: { icon: 'ellipse-outline' as const, color: colors.text.tertiary, fill: false },
};

export function DayTimeline({ plan, onPrayScheduled, onAddPrayerTime }: DayTimelineProps) {
  const rows = buildRows(plan);

  if (rows.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Today&rsquo;s rhythm</Text>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No prayer times set</Text>
          <Text style={styles.emptyText}>
            Add a time and Sacred will pause your apps when it arrives.
          </Text>
          <TouchableOpacity
            onPress={onAddPrayerTime}
            accessibilityRole="button"
            accessibilityLabel="Set prayer times"
            style={styles.emptyButton}
          >
            <Text style={styles.emptyButtonLabel}>Set prayer times</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Today&rsquo;s rhythm</Text>

      <View style={styles.timeline}>
        {rows.map((row, index) => {
          const isLast = index === rows.length - 1;

          if (row.kind === 'session') {
            return (
              <View key={row.key} style={styles.row}>
                <View style={styles.rail}>
                  <View style={[styles.node, styles.nodeSession]}>
                    <Ionicons name="leaf" size={11} color={colors.accent.primary} />
                  </View>
                  {!isLast && <View style={styles.railLine} />}
                </View>

                <View style={[styles.content, isLast && styles.contentLast]}>
                  <Text style={styles.rowTitle}>Unscheduled prayer</Text>
                  <Text style={styles.rowMeta}>
                    {formatClock(row.minutes)} · {Math.max(1, Math.round(row.session.duration / 60))} min
                    {row.session.triggeredBy ? ' · app paused' : ''}
                  </Text>
                </View>
              </View>
            );
          }

          const { prayer } = row;
          const status = STATUS_STYLE[prayer.status];

          return (
            <View key={row.key} style={styles.row}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.node,
                    { borderColor: status.color },
                    status.fill && { backgroundColor: status.color },
                  ]}
                >
                  {prayer.status !== 'upcoming' && (
                    <Ionicons
                      name={status.icon}
                      size={12}
                      color={prayer.status === 'kept' ? '#06201B' : status.color}
                    />
                  )}
                </View>
                {!isLast && <View style={styles.railLine} />}
              </View>

              <View style={[styles.content, isLast && styles.contentLast]}>
                <View style={styles.contentRow}>
                  <View style={styles.contentText}>
                    <Text
                      style={[
                        styles.rowTitle,
                        prayer.status === 'kept' && styles.rowTitleKept,
                      ]}
                    >
                      {prayer.item.name}
                    </Text>
                    <Text
                      style={[
                        styles.rowMeta,
                        prayer.status === 'missed' && styles.rowMetaMissed,
                      ]}
                    >
                      {formatClock(prayer.minutes)} · {prayer.item.duration} min
                      {prayer.status === 'kept' ? ' · kept' : ''}
                      {prayer.status === 'missed' ? ' · missed' : ''}
                    </Text>
                  </View>

                  {prayer.status !== 'kept' && (
                    <TouchableOpacity
                      onPress={() => onPrayScheduled(prayer)}
                      accessibilityRole="button"
                      accessibilityLabel={`Pray ${prayer.item.name} now`}
                      style={[
                        styles.prayButton,
                        prayer.status === 'missed' && styles.prayButtonMissed,
                      ]}
                      hitSlop={6}
                    >
                      <Text
                        style={[
                          styles.prayButtonLabel,
                          prayer.status === 'missed' && styles.prayButtonLabelMissed,
                        ]}
                      >
                        Pray
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: 16,
  },
  timeline: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  row: {
    flexDirection: 'row',
  },
  rail: {
    width: 24,
    alignItems: 'center',
  },
  node: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeSession: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  railLine: {
    flex: 1,
    width: 1.5,
    backgroundColor: colors.borderSubtle,
    marginVertical: 4,
  },
  content: {
    flex: 1,
    marginLeft: 14,
    paddingBottom: 18,
  },
  contentLast: {
    paddingBottom: 18,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contentText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 3,
  },
  rowTitleKept: {
    color: colors.text.secondary,
  },
  rowMeta: {
    fontSize: 13,
    color: colors.text.tertiary,
  },
  rowMetaMissed: {
    color: colors.accent.amber,
  },
  prayButton: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  prayButtonMissed: {
    borderColor: 'rgba(217,119,6,0.4)',
    backgroundColor: 'rgba(217,119,6,0.12)',
  },
  prayButtonLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.primary,
  },
  prayButtonLabelMissed: {
    color: colors.accent.amber,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  emptyButton: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.accent.primary,
  },
  emptyButtonLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
