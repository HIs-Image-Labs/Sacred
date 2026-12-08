import React, { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { colors } from '@/constants/colors';
import { useAppStore } from '@/store/useAppStore';
import { getDailyScripture } from '@/lib/home';
import { getPendingScheduledPrayer, getScheduledDurationMinutes } from '@/lib/prayerSession';

/**
 * The pause offered when the user reaches for something they chose to put down.
 *
 * It deliberately says nothing about which app was blocked. iOS hands back
 * opaque FamilyControls tokens that only the app's own extensions can resolve,
 * so the app genuinely cannot know, and the branch that used to show an app
 * name and icon was unreachable in every build.
 */
export default function InterceptScreen() {
  const router = useRouter();
  const startPrayer = useAppStore((state) => state.startPrayer);
  const dismissIntercept = useAppStore((state) => state.dismissIntercept);
  const prayerSchedule = useAppStore((state) => state.settings.prayerSchedule);
  const todaysPrayers = useAppStore((state) => state.todaysPrayers);

  // Keyed to the calendar day: the verse must not change while it is being
  // read, and picking at random meant any re-render swapped it mid-sentence.
  // Sharing Home's helper also means Home and this screen quote the same verse.
  const dayKey = new Date().toDateString();
  const scripture = useMemo(() => getDailyScripture(new Date(dayKey)), [dayKey]);

  /**
   * How long the pause actually is.
   *
   * Read from the prayer the day plan says is due, through the same helper
   * Home's focus card uses, so the two can never advertise different lengths
   * for the same prayer. It used to be the hardcoded string "2 minute pause".
   */
  const pauseMinutes = useMemo(
    () =>
      getScheduledDurationMinutes(
        getPendingScheduledPrayer(prayerSchedule, todaysPrayers, new Date())
      ),
    [prayerSchedule, todaysPrayers]
  );

  const scale1 = useSharedValue(1);
  const scale2 = useSharedValue(1);
  const opacity1 = useSharedValue(0.3);
  const opacity2 = useSharedValue(0.2);
  const pulseOpacity = useSharedValue(1);

  useEffect(() => {
    scale1.value = withRepeat(
      withSequence(
        withTiming(1.15, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1, false
    );
    opacity1.value = withRepeat(
      withSequence(
        withTiming(0.5, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.3, { duration: 2000, easing: Easing.inOut(Easing.ease) })
      ),
      -1, false
    );
    scale2.value = withRepeat(
      withSequence(
        withTiming(1.1, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2500, easing: Easing.inOut(Easing.ease) })
      ),
      -1, false
    );
    opacity2.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.2, { duration: 2500, easing: Easing.inOut(Easing.ease) })
      ),
      -1, false
    );
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 1000 }),
        withTiming(1, { duration: 1000 })
      ),
      -1, false
    );
  }, []);

  const circle1Style = useAnimatedStyle(() => ({
    transform: [{ scale: scale1.value }],
    opacity: opacity1.value,
  }));

  const circle2Style = useAnimatedStyle(() => ({
    transform: [{ scale: scale2.value }],
    opacity: opacity2.value,
  }));

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulseOpacity.value }));

  const handleBeginPrayer = () => {
    // No triggeredBy: the user chose to pray here. Marking it as app-triggered
    // would have Home's timeline claim an app block it cannot know about.
    startPrayer();
    router.replace('/(modals)/active-prayer');
  };

  const handleNotNow = () => {
    dismissIntercept();
    router.back();
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={colors.gradient.intercept}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.gradient}
      >
        {/* Orb */}
        <View style={styles.orbContainer}>
          <Animated.View style={[styles.orb, styles.orbOuter, circle1Style]} />
          <Animated.View style={[styles.orb, styles.orbInner, circle2Style]} />
        </View>

        <SafeAreaView style={styles.safeArea}>
          {/* Scripture */}
          <View style={styles.content}>
            <Text style={styles.scripture}>"{scripture.text}"</Text>
            <Text style={styles.reference}>— {scripture.reference}</Text>
          </View>

          {/* Duration indicator */}
          <View style={styles.durationContainer}>
            <Animated.View style={[styles.pulseDot, pulseStyle]} />
            <Text style={styles.durationText}>{pauseMinutes} minute pause</Text>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <Button title="Begin Prayer" onPress={handleBeginPrayer} style={styles.beginButton} />
            <TouchableOpacity
              onPress={handleNotNow}
              style={styles.notNowButton}
              accessibilityRole="button"
              accessibilityLabel="Skip this prayer pause for now"
            >
              <Text style={styles.notNowText}>Not now</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  orbContainer: {
    position: 'absolute',
    top: '30%',
    left: '50%',
    transform: [{ translateX: -150 }, { translateY: -150 }],
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {
    position: 'absolute',
    borderRadius: 9999,
  },
  orbOuter: {
    width: 300,
    height: 300,
    backgroundColor: 'rgba(139,92,246,0.2)',
  },
  orbInner: {
    width: 200,
    height: 200,
    backgroundColor: 'rgba(109,40,217,0.2)',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 24,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  scripture: {
    fontSize: 30,
    fontStyle: 'italic',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 42,
    marginBottom: 20,
  },
  reference: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.5)',
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 40,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  durationText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.4)',
  },
  actions: {
    paddingBottom: 20,
  },
  beginButton: {
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  notNowButton: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  notNowText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.35)',
  },
});
