import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { colors } from '@/constants/colors';
import { PrayerScheduleItem } from '@/types';
import { formatClock, parseScheduleTime } from '@/lib/home';
import {
  QUICK_PRAYER_NAMES,
  QUICK_SCHEDULE_DURATIONS,
  buildQuickScheduleItem,
  defaultQuickScheduleDuration,
  nextQuarterHour,
  toScheduleTime,
} from '@/lib/quickSchedule';

interface QuickScheduleSheetProps {
  isVisible: boolean;
  /** Everything already scheduled, so a clash can be caught before the write. */
  schedule: PrayerScheduleItem[];
  /**
   * Stores the prayer time. Resolves to a sentence to show when it could not
   * be stored, or null when it was.
   *
   * A promise rather than a fire-and-forget callback on purpose: the sheet has
   * to be able to stay open and say what went wrong. The sheet this replaces
   * closed unconditionally, which is how a prayer its save handler silently
   * dropped looked exactly like one that had been saved.
   */
  onSave: (item: PrayerScheduleItem) => Promise<string | null>;
  onClose: () => void;
}

export function QuickScheduleSheet({
  isVisible,
  schedule,
  onSave,
  onClose,
}: QuickScheduleSheetProps) {
  const [name, setName] = useState('');
  const [time, setTime] = useState(() => nextQuarterHour(new Date()));
  const [duration, setDuration] = useState(() => defaultQuickScheduleDuration(schedule));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // iOS shows the spinner inline; Android's picker is a dialog the user opens.
  const [isPickerOpen, setIsPickerOpen] = useState(Platform.OS === 'ios');

  // Each opening starts fresh: a stale draft from last time, or an error about
  // a clash the user has since deleted, would both be nonsense on arrival.
  useEffect(() => {
    if (!isVisible) return;

    setName('');
    setTime(nextQuarterHour(new Date()));
    setDuration(defaultQuickScheduleDuration(schedule));
    setError(null);
    setIsSaving(false);
    setIsPickerOpen(Platform.OS === 'ios');
    // Only the opening matters; re-running this on every schedule change would
    // wipe what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible]);

  const scheduleTime = toScheduleTime(time);
  const minutes = parseScheduleTime(scheduleTime);

  const handleTimeChange = (_event: unknown, picked?: Date) => {
    if (Platform.OS === 'android') {
      setIsPickerOpen(false);
    }
    if (picked) {
      setTime(picked);
      // The old value is what the complaint was about; keep nothing stale.
      setError(null);
    }
  };

  const handleSave = async () => {
    if (isSaving) return;

    const result = buildQuickScheduleItem({ name, time: scheduleTime, duration }, schedule);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setError(null);
    setIsSaving(true);
    const failure = await onSave(result.item);
    setIsSaving(false);

    if (failure) {
      // Stay open so the user can retry without typing it all again.
      setError(failure);
      return;
    }

    onClose();
  };

  return (
    <BottomSheet isVisible={isVisible} onClose={onClose} snapPoint={0.82}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>New prayer time</Text>
            <Text style={styles.subtitle}>
              Sacred pauses your apps every day at this time.
            </Text>
          </View>

          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close without scheduling"
            style={styles.closeButton}
            hitSlop={10}
          >
            <Text style={styles.closeLabel}>Cancel</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>Time</Text>
        <TouchableOpacity
          onPress={() => Platform.OS === 'android' && setIsPickerOpen(true)}
          accessibilityRole={Platform.OS === 'android' ? 'button' : 'text'}
          accessibilityLabel={`Prayer time, ${minutes === null ? scheduleTime : formatClock(minutes)}`}
          style={styles.timeValue}
          disabled={Platform.OS !== 'android'}
        >
          <Text style={styles.timeValueLabel}>
            {minutes === null ? scheduleTime : formatClock(minutes)}
          </Text>
        </TouchableOpacity>

        {isPickerOpen && (
          <DateTimePicker
            testID="quick-schedule-time-picker"
            accessibilityLabel="Pick the prayer time"
            value={time}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleTimeChange}
            textColor={colors.text.primary}
            style={styles.timePicker}
          />
        )}

        <Text style={styles.sectionLabel}>Name</Text>
        <TextInput
          value={name}
          onChangeText={(next) => {
            setName(next);
            setError(null);
          }}
          placeholder="What is this prayer called?"
          placeholderTextColor={colors.text.tertiary}
          accessibilityLabel="Prayer name"
          style={styles.nameInput}
          returnKeyType="done"
        />

        <View style={styles.chipRow}>
          {QUICK_PRAYER_NAMES.map((preset) => {
            const selected = name === preset;

            return (
              <TouchableOpacity
                key={preset}
                onPress={() => {
                  setName(preset);
                  setError(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Name it ${preset}`}
                accessibilityState={{ selected }}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                  {preset.replace(' Prayer', '')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Length</Text>
        <View style={styles.chipRow}>
          {QUICK_SCHEDULE_DURATIONS.map((option) => {
            const selected = duration === option;

            return (
              <TouchableOpacity
                key={option}
                onPress={() => setDuration(option)}
                accessibilityRole="button"
                accessibilityLabel={`${option} minutes`}
                accessibilityState={{ selected }}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                  {option}m
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <TouchableOpacity
          onPress={handleSave}
          accessibilityRole="button"
          accessibilityLabel="Add this prayer time"
          accessibilityState={{ disabled: isSaving, busy: isSaving }}
          style={[styles.saveButton, isSaving && styles.saveButtonSaving]}
        >
          <Text style={styles.saveLabel}>{isSaving ? 'Saving…' : 'Add prayer time'}</Text>
        </TouchableOpacity>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 4,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text.primary,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.text.secondary,
    lineHeight: 20,
  },
  closeButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  closeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.text.tertiary,
    marginBottom: 10,
  },
  timeValue: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  timeValueLabel: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text.primary,
  },
  timePicker: {
    alignSelf: 'stretch',
  },
  nameInput: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text.primary,
    marginBottom: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.accent.primary,
    backgroundColor: colors.accent.primaryLight,
  },
  chipLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  chipLabelSelected: {
    color: colors.accent.primary,
  },
  error: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.accent.destructive,
    marginBottom: 14,
    lineHeight: 20,
  },
  saveButton: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    backgroundColor: colors.accent.primary,
  },
  saveButtonSaving: {
    opacity: 0.6,
  },
  saveLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
