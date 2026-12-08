import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { UserPrayer } from '@/types';

interface PrayerCardProps {
  prayer: UserPrayer;
  onPress: () => void;
  /** Accelerator for the same actions the two buttons expose. */
  onLongPress: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
}

/**
 * One prayer in the library.
 *
 * The card is a plain View rather than one big touchable: an accessible
 * container swallows the elements inside it, so a card that was itself a button
 * left the favourite and delete controls invisible to VoiceOver. Only the text
 * area opens the prayer, and the two actions sit beside it as their own
 * buttons — each with a visible icon, because the long press that used to be
 * the only way to reach them announced itself nowhere and is not something
 * every user can perform.
 */
export function PrayerCard({
  prayer,
  onPress,
  onLongPress,
  onToggleFavorite,
  onDelete,
}: PrayerCardProps) {
  return (
    <View style={styles.prayerCard}>
      {/* Teal accent bar */}
      <View style={styles.prayerAccentBar} />
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={500}
        accessibilityRole="button"
        accessibilityLabel={`${prayer.title}. ${prayer.excerpt}`}
        accessibilityHint="Opens this prayer for editing"
        style={styles.prayerContent}
      >
        <Text style={styles.prayerTitle}>{prayer.title}</Text>
        <Text style={styles.prayerExcerpt} numberOfLines={2}>
          {prayer.excerpt}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onToggleFavorite}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        // A switch role, so the favourited state is spoken as on/off rather
        // than left to the icon shape.
        accessibilityRole="switch"
        accessibilityLabel={`Favorite ${prayer.title}`}
        accessibilityState={{ checked: prayer.isFavorite }}
      >
        <Ionicons
          name={prayer.isFavorite ? 'heart' : 'heart-outline'}
          size={20}
          color={prayer.isFavorite ? colors.accent.destructive : colors.text.tertiary}
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onDelete}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${prayer.title}`}
        accessibilityHint="Asks for confirmation first"
      >
        <Ionicons name="trash-outline" size={20} color={colors.text.tertiary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  prayerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    minHeight: 80,
  },
  prayerAccentBar: {
    width: 4,
    alignSelf: 'stretch',
    backgroundColor: colors.accent.primary,
  },
  prayerContent: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  prayerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 4,
  },
  prayerExcerpt: {
    fontSize: 13,
    color: colors.text.secondary,
    lineHeight: 18,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
