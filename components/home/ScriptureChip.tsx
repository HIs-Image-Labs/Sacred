import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, LayoutAnimation, Platform, UIManager } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { Scripture } from '@/types';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface ScriptureChipProps {
  scripture: Scripture;
}

/** Today's verse, collapsed to the line itself and expandable for the reflection. */
export function ScriptureChip({ scripture }: ScriptureChipProps) {
  const [expanded, setExpanded] = useState(false);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((value) => !value);
  };

  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`Verse of the day. ${scripture.text} ${scripture.reference}`}
      accessibilityHint={expanded ? 'Collapses the reflection' : 'Expands the reflection'}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.header}>
        <Ionicons name="book-outline" size={14} color={colors.accent.primary} />
        <Text style={styles.headerLabel}>VERSE OF THE DAY</Text>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.text.tertiary}
        />
      </View>

      <Text style={styles.verse}>&ldquo;{scripture.text}&rdquo;</Text>
      <Text style={styles.reference}>{scripture.reference}</Text>

      {expanded && scripture.whyToday && (
        <View style={styles.reflection}>
          <Text style={styles.reflectionLabel}>WHY TODAY</Text>
          <Text style={styles.reflectionText}>{scripture.whyToday}</Text>
        </View>
      )}
    </Pressable>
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
  cardPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  headerLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.text.secondary,
  },
  verse: {
    fontSize: 17,
    lineHeight: 26,
    color: colors.text.primary,
    fontWeight: '500',
    marginBottom: 8,
  },
  reference: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent.primary,
  },
  reflection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  reflectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.text.tertiary,
    marginBottom: 6,
  },
  reflectionText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.text.secondary,
  },
});
