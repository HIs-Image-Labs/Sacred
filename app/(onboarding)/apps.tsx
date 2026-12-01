import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { useAppSelection } from '@/hooks/useAppSelection';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/**
 * Onboarding step where the user picks which apps Sacred pauses.
 *
 * This used to show a hand-written grid of brand tiles (Instagram, TikTok…)
 * whose ids were stored but could never shield anything: iOS does not allow an
 * app to block another app by bundle id. The only route is Apple's own
 * FamilyActivityPicker, which runs out-of-process and returns opaque tokens,
 * so the choosing happens in a system sheet rather than in this screen.
 */
export default function AppsScreen() {
  const router = useRouter();
  const { selection, label, isBusy, isSupported, support, openPicker } =
    useAppSelection();

  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleContinue = () => {
    router.push('/(onboarding)/frequency');
  };

  const unavailableNote =
    support === 'unsupported-platform'
      ? 'App pausing uses Apple Screen Time and is only available on iPhone and iPad.'
      : 'App pausing needs a full build of Sacred — it is unavailable in Expo Go and on the Simulator.';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Which apps distract you?</Text>
        <Text style={styles.subtitle}>Sacred will pause these during prayer</Text>

        <AnimatedTouchable
          style={[styles.pickerCard, animatedStyle]}
          onPress={() => void openPicker()}
          onPressIn={() => {
            scale.value = withSpring(0.97, { damping: 15 });
          }}
          onPressOut={() => {
            scale.value = withSpring(1, { damping: 15 });
          }}
          activeOpacity={1}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Choose apps to pause"
        >
          <LinearGradient
            colors={colors.gradients.teal}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.pickerGradient}
          >
            {isBusy ? (
              <ActivityIndicator color="#ffffff" size="large" />
            ) : (
              <Ionicons name="apps" size={44} color="#ffffff" />
            )}
            <Text style={styles.pickerTitle}>
              {selection.hasSelection ? 'Edit your list' : 'Choose apps'}
            </Text>
            <Text style={styles.pickerSubtitle}>
              {selection.hasSelection
                ? label
                : 'Pick apps, categories or websites'}
            </Text>
          </LinearGradient>
        </AnimatedTouchable>

        {selection.hasSelection && (
          <View style={styles.selectedRow}>
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={colors.accent.teal}
            />
            <Text style={styles.selectedText}>
              {label} will be paused during prayer
            </Text>
          </View>
        )}

        <View style={styles.infoCard}>
          <Ionicons
            name="lock-closed-outline"
            size={18}
            color={colors.text.secondary}
          />
          <Text style={styles.infoText}>
            Apple keeps your choice private. Sacred is told how many apps you
            picked, never which ones.
          </Text>
        </View>

        {!isSupported && (
          <View style={styles.warningCard}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.accent.amber}
            />
            <Text style={styles.warningText}>{unavailableNote}</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={selection.hasSelection ? 'Continue' : 'Skip for now'}
          onPress={handleContinue}
          gradient={colors.gradients.teal}
        />
        {!selection.hasSelection && Platform.OS === 'ios' && (
          <Text style={styles.footerNote}>
            Without a list, Sacred pauses every app during prayer.
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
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
  pickerCard: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  pickerGradient: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 24,
    gap: 10,
  },
  pickerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
  },
  pickerSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  selectedText: {
    flex: 1,
    fontSize: 14,
    color: colors.text.primary,
  },
  infoCard: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 24,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text.secondary,
  },
  warningCard: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    marginBottom: 100,
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text.secondary,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 24,
    paddingBottom: 48,
    backgroundColor: colors.background,
  },
  footerNote: {
    marginTop: 12,
    fontSize: 12,
    textAlign: 'center',
    color: colors.text.tertiary,
  },
});
