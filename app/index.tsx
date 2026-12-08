import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors } from '@/constants/colors';

/**
 * The app's only routing decision.
 *
 * Previously this checked isOnboarded alone, which is in-memory and starts
 * false, so it always redirected to the welcome screen - and sign-in/sign-up
 * then replaced straight to /(tabs). The result was that the value, apps and
 * frequency screens were unreachable and onboarding never ran, while returning
 * users saw the welcome screen on every launch.
 *
 * Both questions are now asked in order, and neither is answered from an
 * unresolved value:
 *   1. Is there a session? (waits for auth.initialized)
 *   2. Has this account onboarded? (waits for onboardingStatus === 'ready')
 */
export default function Index() {
  const authInitialized = useAuthStore((state) => state.initialized);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isOnboarded = useAppStore((state) => state.isOnboarded);
  const onboardingStatus = useAppStore((state) => state.onboardingStatus);

  // Waiting on the stored session, or on this account's onboarding flag.
  const resolvingOnboarding = isAuthenticated && onboardingStatus !== 'ready';

  if (!authInitialized || resolvingOnboarding) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.accent.primary} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  if (!isOnboarded) {
    // Signed in but never finished setup - resume at the first screen after auth.
    return <Redirect href="/(onboarding)/value" />;
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
