import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';

/** What this screen will hold, named plainly so the wait makes sense. */
const COMING = [
  { icon: 'grid-outline', text: 'A 12-week map of every day you pray' },
  { icon: 'time-outline', text: 'The time of day you pray most' },
  { icon: 'trophy-outline', text: 'Badges for your first prayer, your streaks and your hours' },
];

interface JourneyEmptyStateProps {
  /** Opens the prayer schedule, which is the one thing to do from here. */
  onSetPrayerTimes: () => void;
}

/**
 * The first-run state.
 *
 * An account with no history has nothing true to chart, and four zeros beside
 * a flat chart reads as failure rather than as a beginning. This says what will
 * appear here instead, and offers the single step that starts it.
 */
export function JourneyEmptyState({ onSetPrayerTimes }: JourneyEmptyStateProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        <Ionicons name="footsteps-outline" size={24} color={colors.accent.primary} />
      </View>

      <Text style={styles.title}>Your journey starts with one prayer</Text>
      <Text style={styles.body}>
        Nothing here is estimated or filled in. Once you pray, this screen fills with your own
        history.
      </Text>

      {COMING.map((item) => (
        <View key={item.text} style={styles.row}>
          <Ionicons
            name={item.icon as keyof typeof Ionicons.glyphMap}
            size={16}
            color={colors.text.tertiary}
          />
          <Text style={styles.rowText}>{item.text}</Text>
        </View>
      ))}

      <TouchableOpacity
        onPress={onSetPrayerTimes}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Set your prayer times"
        style={styles.button}
      >
        <Text style={styles.buttonText}>Set your prayer times</Text>
      </TouchableOpacity>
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
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent.primaryLight,
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: 6,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text.secondary,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  rowText: {
    flex: 1,
    fontSize: 13,
    color: colors.text.secondary,
  },
  button: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: colors.accent.primary,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
