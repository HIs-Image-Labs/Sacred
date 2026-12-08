import React from 'react';
import { TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { colors } from '@/constants/colors';

/** Diameter of the button. */
export const FAB_SIZE = 56;

/** Gap between the button and the bottom of the screen it floats over. */
export const FAB_BOTTOM_INSET = 24;

/**
 * How much empty space a scrolling screen must leave below its content.
 *
 * The button is absolutely positioned over the scroll view, so without this
 * much room at the end of the list it sits on top of the last row — on Home,
 * that is the last prayer of the day and its Pray button. Exported so the
 * screen's bottom spacer is derived from the button's own geometry rather than
 * a number that quietly stops matching it.
 */
export const FAB_CLEARANCE = FAB_BOTTOM_INSET + FAB_SIZE + 16;

interface FloatingActionButtonProps {
  onPress: () => void;
  /**
   * Required: a round button with only an icon in it is unusable with a screen
   * reader unless it says what it does.
   */
  accessibilityLabel: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

export function FloatingActionButton({
  onPress,
  accessibilityLabel,
  icon = 'add',
}: FloatingActionButtonProps) {
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    scale.value = withSpring(0.9, { damping: 15 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15 });
  };

  const handlePress = () => {
    // Trigger haptic feedback
    if (Platform.OS === 'ios') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedTouchable
      style={[styles.fab, animatedStyle]}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      activeOpacity={1}
    >
      <Ionicons name={icon} size={28} color="#ffffff" />
    </AnimatedTouchable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: FAB_BOTTOM_INSET,
    right: 24,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: 9999,
    backgroundColor: colors.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
});
