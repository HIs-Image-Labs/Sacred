import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '@/constants/colors';
import { Focus, formatClock, formatCountdown, formatElapsed } from '@/lib/home';

interface PrayerFocusCardProps {
  focus: Focus;
  /** Start the prayer the card is pointing at. */
  onPray: () => void;
  /** Open the schedule editor. */
  onEditSchedule: () => void;
  /** Return to a session already in progress. */
  onResume: () => void;
}

interface CardCopy {
  eyebrow: string;
  headline: string;
  support: string;
  action: string | null;
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'brand' | 'attention' | 'calm';
}

function getCopy(focus: Focus): CardCopy {
  switch (focus.kind) {
    case 'in-session':
      return {
        eyebrow: 'In prayer',
        headline: formatElapsed(focus.elapsedSeconds),
        support: 'Tap to return to your session',
        action: 'Return to prayer',
        icon: 'radio-button-on',
        tone: 'calm',
      };

    case 'missed':
      return {
        eyebrow: 'Missed',
        headline: focus.prayer.item.name,
        support: `It was set for ${formatClock(focus.prayer.minutes)}. There is still time.`,
        action: `Pray it now`,
        icon: 'time-outline',
        tone: 'attention',
      };

    case 'upcoming':
      return {
        eyebrow: 'Next',
        headline: focus.prayer.item.name,
        support: `${formatClock(focus.prayer.minutes)} · ${focus.prayer.item.duration} min · ${formatCountdown(
          focus.minutesUntil
        )}`,
        action: 'Pray now',
        icon: 'leaf-outline',
        tone: 'brand',
      };

    case 'complete':
      return {
        eyebrow: 'Today',
        headline: 'Every prayer kept',
        support:
          focus.keptCount === 1
            ? 'One prayer today. Rest well.'
            : `All ${focus.keptCount} prayers today. Rest well.`,
        action: 'Pray once more',
        icon: 'checkmark-circle-outline',
        tone: 'calm',
      };

    case 'no-schedule':
    default:
      return {
        eyebrow: 'Set up',
        headline: 'No prayer times yet',
        support: 'Choose when your day should pause for prayer.',
        action: 'Set prayer times',
        icon: 'add-circle-outline',
        tone: 'brand',
      };
  }
}

export function PrayerFocusCard({
  focus,
  onPray,
  onEditSchedule,
  onResume,
}: PrayerFocusCardProps) {
  const copy = getCopy(focus);

  const handleAction = () => {
    if (focus.kind === 'in-session') return onResume();
    if (focus.kind === 'no-schedule') return onEditSchedule();
    return onPray();
  };

  const gradient =
    copy.tone === 'attention'
      ? (['#3A2206', '#241503', '#140B02'] as const)
      : copy.tone === 'calm'
        ? (['#0F2922', '#0C1F1A', '#0A1512'] as const)
        : colors.gradient.brand;

  const accent = copy.tone === 'attention' ? colors.accent.amber : colors.accent.primary;

  return (
    <LinearGradient
      colors={gradient as readonly [string, string, ...string[]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.row}>
        <View style={[styles.iconBadge, { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
          <Ionicons name={copy.icon} size={20} color={accent} />
        </View>
        <Text style={[styles.eyebrow, { color: accent }]}>{copy.eyebrow.toUpperCase()}</Text>
      </View>

      <Text
        style={[styles.headline, focus.kind === 'in-session' && styles.headlineTimer]}
        accessibilityRole="header"
      >
        {copy.headline}
      </Text>
      <Text style={styles.support}>{copy.support}</Text>

      {copy.action && (
        <Pressable
          onPress={handleAction}
          accessibilityRole="button"
          accessibilityLabel={copy.action}
          style={({ pressed }) => [
            styles.actionButton,
            { backgroundColor: copy.tone === 'attention' ? colors.accent.amber : '#FFFFFF' },
            pressed && styles.actionButtonPressed,
          ]}
        >
          <Text
            style={[
              styles.actionLabel,
              { color: copy.tone === 'attention' ? '#1A0F02' : '#0A1512' },
            ]}
          >
            {copy.action}
          </Text>
        </Pressable>
      )}

      {focus.kind !== 'no-schedule' && (
        <TouchableOpacity
          onPress={onEditSchedule}
          accessibilityRole="button"
          accessibilityLabel="Edit prayer times"
          style={styles.secondaryAction}
          hitSlop={8}
        >
          <Text style={styles.secondaryLabel}>Edit prayer times</Text>
          <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.65)" />
        </TouchableOpacity>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 22,
    marginBottom: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  headline: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  headlineTimer: {
    fontSize: 44,
    fontVariant: ['tabular-nums'],
  },
  support: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 20,
    marginBottom: 20,
  },
  actionButton: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonPressed: {
    opacity: 0.85,
  },
  actionLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 14,
  },
  secondaryLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.65)',
  },
});
