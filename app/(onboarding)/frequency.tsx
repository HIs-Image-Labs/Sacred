import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import {
  createPrayerScheduleItem,
  getPrayerSchedule,
  updateUserSettings,
} from '@/lib/database';
import { buildScheduleForFrequency, shouldSeedSchedule } from '@/lib/onboarding';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

interface OptionProps {
  title: string;
  description: string;
  icon: string;
  isSelected: boolean;
  onSelect: () => void;
}

function Option({ title, description, icon, isSelected, onSelect }: OptionProps) {
  const scale = useSharedValue(1);
  
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  
  const handlePressIn = () => {
    scale.value = withSpring(0.98, { damping: 15 });
  };
  
  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15 });
  };
  
  const content = (
    <>
      <View style={[styles.iconContainer, isSelected && styles.iconContainerSelected]}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <View style={styles.optionTextContainer}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={[styles.optionDescription, isSelected && styles.optionDescriptionSelected]}>
          {description}
        </Text>
      </View>
      <View style={[styles.radio, isSelected && styles.radioSelected]}>
        {isSelected && <View style={styles.radioInner} />}
      </View>
    </>
  );
  
  // One label for the whole row: a screen reader should hear the option and
  // what it means as a single choice, not as three unrelated fragments.
  const accessibility = {
    accessibilityRole: 'radio' as const,
    accessibilityLabel: `${title}. ${description}`,
    accessibilityState: { selected: isSelected },
  };

  if (isSelected) {
    return (
      <AnimatedTouchable
        style={animatedStyle}
        onPress={onSelect}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
        {...accessibility}
      >
        <LinearGradient
          colors={colors.gradients.teal}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.option}
        >
          {content}
        </LinearGradient>
      </AnimatedTouchable>
    );
  }
  
  return (
    <AnimatedTouchable
      style={[styles.option, styles.optionUnselected, animatedStyle]}
      onPress={onSelect}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      activeOpacity={1}
      {...accessibility}
    >
      {content}
    </AnimatedTouchable>
  );
}

export default function FrequencyScreen() {
  const router = useRouter();
  const { updateSettings, completeOnboarding, loadPrayerSchedule } = useAppStore();
  const userId = useAuthStore((state) => state.user?.id);
  const [selected, setSelected] = useState<'once' | 'few' | 'every'>('few');
  // A ref, not state, guards the setup handler: two taps in the same frame
  // both read the pre-render value of a state flag, which is how a double-tap
  // ran the whole setup twice and wrote the generated schedule twice over. The
  // flag is never cleared — this handler leaves the screen for good.
  const savingRef = useRef(false);
  
  const options = [
    {
      id: 'once' as const,
      title: 'Once daily',
      description: 'A single intentional moment',
      icon: '☀️',
    },
    {
      id: 'few' as const,
      title: 'A few times',
      description: 'Brief pauses throughout the day',
      icon: '🌤️',
    },
    {
      id: 'every' as const,
      title: 'Every time',
      description: 'Transform each interruption',
      icon: '✨',
    },
  ];
  
  /**
   * Turns the chosen rhythm into real prayer times on the account.
   *
   * Seeds only an account with no schedule at all — see shouldSeedSchedule for
   * why replacing is never safe here. The inserts run one at a time on
   * purpose: createPrayerScheduleItem derives sort_order from the highest row
   * already stored, so parallel inserts would all read the same value and the
   * schedule would come back in an arbitrary order.
   *
   * The store is then filled by loadPrayerSchedule rather than from the
   * returned rows. It is the only writer of scheduleLoadedFor, which is what
   * useShieldSync waits for before registering anything with iOS, and it
   * re-reads the rows the server actually kept. That costs one extra read,
   * once, at the end of onboarding.
   */
  const applyGeneratedSchedule = async (accountId: string) => {
    try {
      const existing = await getPrayerSchedule(accountId);

      if (shouldSeedSchedule(existing)) {
        for (const item of buildScheduleForFrequency(selected)) {
          await createPrayerScheduleItem(accountId, {
            name: item.name,
            time: item.time,
            duration: item.duration,
            enabled: item.enabled,
          });
        }
      }
    } catch (error) {
      // Onboarding still completes: the schedule screen can create these
      // later, and trapping the user on this step over a dropped connection
      // is worse than starting them with no prayer times.
      console.error('Error creating the starting prayer schedule:', error);
    }

    // Runs even after a failed or partial write so the store reflects whatever
    // the account really has. loadPrayerSchedule handles its own errors.
    await loadPrayerSchedule(accountId);
  };

  const handleSetup = async () => {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;

    updateSettings({ frequency: selected });

    // Persist the choice so it survives a reinstall. Onboarding is still
    // marked complete if this fails - the frequency has a server-side default
    // and is editable in settings, so a failed write is not worth trapping the
    // user in the flow.
    if (userId) {
      try {
        await updateUserSettings(userId, { frequency: selected });
      } catch (error) {
        console.error('Error saving prayer frequency:', error);
      }

      await applyGeneratedSchedule(userId);
    }

    // Last, and in this order: completeOnboarding flips the router into the
    // tabs, so the schedule has to be in the store before it runs or Home
    // renders "No prayer times yet" and the shield sync has nothing to
    // register.
    await completeOnboarding(userId);
    router.replace('/(tabs)');
  };
  
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>How often to pause?</Text>
        <Text style={styles.subtitle}>Choose what feels right for you</Text>
        
        <View style={styles.options}>
          {options.map((option) => (
            <Option
              key={option.id}
              title={option.title}
              description={option.description}
              icon={option.icon}
              isSelected={selected === option.id}
              onSelect={() => setSelected(option.id)}
            />
          ))}
        </View>
      </View>
      
      <View style={styles.footer}>
        <Button
          title="Set Up Sacred"
          onPress={handleSetup}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text.primary,
    marginTop: 20,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.text.secondary,
    marginBottom: 32,
  },
  options: {
    gap: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderRadius: 20,
    gap: 16,
  },
  optionUnselected: {
    backgroundColor: colors.card,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSelected: {
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  icon: {
    fontSize: 24,
  },
  optionTextContainer: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text.primary,
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 14,
    color: colors.text.secondary,
  },
  optionDescriptionSelected: {
    color: 'rgba(255,255,255,0.7)',
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.text.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: '#ffffff',
    backgroundColor: '#ffffff',
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent.teal,
  },
  footer: {
    padding: 24,
    paddingBottom: 48,
  },
});
