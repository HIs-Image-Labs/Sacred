import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { Achievement, countUnlocked } from '@/lib/journey';

interface AchievementGridProps {
  achievements: Achievement[];
}

/**
 * The badges, earned and not yet earned.
 *
 * Locked badges are shown rather than hidden: the thresholds are the point, and
 * each one carries how far along the user is, so the grid reads as a map of
 * what is next instead of a wall of mystery.
 */
export function AchievementGrid({ achievements }: AchievementGridProps) {
  const unlocked = countUnlocked(achievements);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>BADGES</Text>
        <Text style={styles.headerValue}>
          {unlocked} of {achievements.length} earned
        </Text>
      </View>

      <View style={styles.grid}>
        {achievements.map((badge) => (
          <View
            key={badge.key}
            style={[styles.badge, badge.unlocked && styles.badgeUnlocked]}
            accessible
            accessibilityLabel={`${badge.title}. ${
              badge.unlocked ? 'Earned' : 'Not earned'
            }. ${badge.description}. ${badge.detail}.`}
          >
            <View style={[styles.icon, badge.unlocked && styles.iconUnlocked]}>
              <Ionicons
                name={badge.icon as keyof typeof Ionicons.glyphMap}
                size={20}
                color={badge.unlocked ? colors.accent.primary : colors.text.tertiary}
              />
            </View>

            <Text style={[styles.title, badge.unlocked && styles.titleUnlocked]}>
              {badge.title}
            </Text>
            <Text style={styles.detail}>{badge.detail}</Text>

            {/* Only worth a bar once there is progress to show. */}
            {!badge.unlocked && badge.progress > 0 && (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(badge.progress * 100)}%` }]} />
              </View>
            )}
          </View>
        ))}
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  badge: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.background,
    padding: 14,
  },
  badgeUnlocked: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primaryLight,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    marginBottom: 10,
  },
  iconUnlocked: {
    backgroundColor: colors.accent.primaryLight,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.secondary,
    marginBottom: 2,
  },
  titleUnlocked: {
    color: colors.text.primary,
  },
  detail: {
    fontSize: 11,
    color: colors.text.tertiary,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: 10,
  },
  fill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accent.primary,
  },
});
