import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '@/constants/colors';

interface HistoryNoticeProps {
  text: string;
}

/**
 * Stands in for the history charts when the history is not in hand.
 *
 * Drawing an empty grid while the query is in flight, or after it failed, would
 * claim the user prayed on none of those days.
 */
export function HistoryNotice({ text }: HistoryNoticeProps) {
  return (
    <View style={styles.card} accessible accessibilityRole="alert" accessibilityLabel={text}>
      <Text style={styles.text}>{text}</Text>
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
  text: {
    fontSize: 14,
    color: colors.text.secondary,
  },
});
