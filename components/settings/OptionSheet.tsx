import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';
import { BottomSheet } from '@/components/ui/BottomSheet';

interface OptionSheetProps<T extends string | number> {
  isVisible: boolean;
  title: string;
  /** Why the setting matters, in one line. Optional. */
  description?: string;
  options: readonly T[];
  selected: T;
  formatOption: (value: T) => string;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/**
 * The Settings screen's picker: a bottom sheet of mutually exclusive options.
 *
 * A sheet rather than Alert.alert, which the prayer-schedule modal uses, so the
 * current value can be shown as selected and the list can grow past the three
 * or four buttons an alert stays readable with.
 */
export function OptionSheet<T extends string | number>({
  isVisible,
  title,
  description,
  options,
  selected,
  formatOption,
  onSelect,
  onClose,
}: OptionSheetProps<T>) {
  // Tall enough for the longest list the screen offers (ten daily goals)
  // without the sheet needing to scroll.
  const snapPoint = Math.min(0.85, 0.28 + options.length * 0.06);

  return (
    <BottomSheet isVisible={isVisible} onClose={onClose} snapPoint={snapPoint}>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}

      <View style={styles.group}>
        {options.map((option, index) => {
          const isSelected = option === selected;

          return (
            <React.Fragment key={String(option)}>
              {index > 0 && <View style={styles.separator} />}
              <TouchableOpacity
                style={styles.option}
                onPress={() => onSelect(option)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={formatOption(option)}
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={[styles.optionLabel, isSelected && styles.optionLabelSelected]}>
                  {formatOption(option)}
                </Text>
                {isSelected && (
                  <Ionicons name="checkmark" size={18} color={colors.accent.primary} />
                )}
              </TouchableOpacity>
            </React.Fragment>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text.primary,
    marginTop: 8,
    marginBottom: 4,
  },
  description: {
    fontSize: 13,
    color: colors.text.tertiary,
    marginBottom: 16,
    lineHeight: 18,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginTop: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  optionLabel: {
    fontSize: 16,
    color: colors.text.primary,
  },
  optionLabelSelected: {
    color: colors.accent.primary,
    fontWeight: '600',
  },
  separator: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginLeft: 16,
  },
});
