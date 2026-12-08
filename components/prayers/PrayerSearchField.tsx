import React from 'react';
import { View, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';

interface PrayerSearchFieldProps {
  value: string;
  onChangeText: (value: string) => void;
}

/**
 * The library's search box.
 *
 * Filtering happens as the user types against the already-loaded list (see
 * selectVisiblePrayers), so there is no debounce and no refetch — a library of
 * personal prayers is small enough that matching locally is instant and works
 * offline.
 *
 * The clear button is rendered rather than left to iOS's clearButtonMode so it
 * exists on Android too and can carry its own label; it only appears once there
 * is something to clear.
 */
export function PrayerSearchField({ value, onChangeText }: PrayerSearchFieldProps) {
  return (
    <View style={styles.container}>
      <Ionicons name="search" size={16} color={colors.text.tertiary} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder="Search prayers"
        placeholderTextColor={colors.text.tertiary}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search prayers"
        accessibilityHint="Filters your prayers by title and text"
      />
      {value.length > 0 && (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Ionicons name="close-circle" size={18} color={colors.text.tertiary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 24,
    marginBottom: 16,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.text.primary,
    // The bare input is vertically centred by the row; padding would offset it.
    padding: 0,
  },
});
