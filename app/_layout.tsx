import { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform, StyleSheet } from 'react-native';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { colors } from '@/constants/colors';
import { useAuthStore } from '@/store/useAuthStore';
import { usePrayerStore } from '@/store/usePrayerStore';
import { PrayerLockScreen } from '@/components/PrayerLockScreen';
import { useAppStore } from '@/store/useAppStore';
import {
  addNotificationResponseListener,
  addNotificationReceivedListener,
  requestNotificationPermissions,
  syncPrayerScheduleItems,
} from '@/services/notificationService';
import { addPrayerCompletedListener, addPrayerDismissedListener } from '@/services/nativePrayerOverlay';
import { notificationScheduleFor } from '@/lib/settings';
import { createPrayerSession, updateUserStatsAfterPrayer } from '@/lib/database';
import { buildNativePrayerRecord } from '@/lib/prayerSession';
import { useActivePrayer } from '@/hooks/useActivePrayer';
import { useShieldSync } from '@/hooks/useShieldSync';

// Unified prayer interruption service (Android + iOS)
import {
  initializePrayerInterruption,
  updatePrayerSchedule as updateUnifiedPrayerSchedule,
  getPrayerInterruptionInfo,
  clearBlockedApps,
} from '@/services/prayerInterruption';

export default function RootLayout() {
  const router = useRouter();
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const user = useAuthStore((state) => state.user);
  const { showLockScreen, isLockScreenVisible, hideLockScreen, startSession, currentScheduleName, currentDuration } = usePrayerStore();
  const { settings, scheduleLoadedFor, loadPrayerSchedule, hydrateOnboarding } = useAppStore();
  const authInitialized = useAuthStore((state) => state.initialized);
  // Gates notification scheduling on the permission prompt having resolved, so
  // the schedule-change effect below is the only place that schedules.
  const [notificationsGranted, setNotificationsGranted] = useState(false);

  useEffect(() => {
    initializeAuth();

    const info = getPrayerInterruptionInfo();
    console.log('🙏 Prayer Interruption:', info);

    const setupNotifications = async () => {
      const granted = await requestNotificationPermissions();
      setNotificationsGranted(granted);

      if (granted) {
        // Scheduling itself is left to the [settings.prayerSchedule] effect
        // below. Doing it here as well meant both effects ran a concurrent
        // cancel-then-schedule pass on mount, which duplicated reminders.
        // iOS asks for Screen Time access from the app picker instead, and
        // useShieldSync schedules once the account's prayers have loaded.
        if (Platform.OS === 'android') {
          await initializePrayerInterruption(settings.prayerSchedule);
        }
      } else {
        console.warn('⚠️ Notification permission denied — prayer reminders are off');
      }
    };

    setupNotifications();

    // Android: prayer completed in the native overlay — save session to Supabase
    const unsubscribePrayerCompleted = addPrayerCompletedListener(async (scheduleId) => {
      console.log('✅ Prayer completed (Android):', scheduleId);
      const currentUser = useAuthStore.getState().user;
      if (!currentUser) return;

      const now = new Date();
      // Seconds, like every other duration in the app — lib/database converts
      // to the stored minutes once, at the write.
      const record = buildNativePrayerRecord(
        useAppStore.getState().settings.prayerSchedule,
        scheduleId,
        now
      );

      try {
        await createPrayerSession(currentUser.id, record);
        await updateUserStatsAfterPrayer(currentUser.id, record.duration, now);
        console.log('✅ Android prayer session saved');
      } catch (error) {
        console.error('Error saving Android prayer session:', error);
      }
    });

    const unsubscribePrayerDismissed = addPrayerDismissedListener((scheduleId) => {
      console.log('❌ Prayer dismissed (Android):', scheduleId);
    });

    // Background notification tap — shows prayer lock screen
    const subscription1 = addNotificationResponseListener((response) => {
      const data = response.notification.request.content.data;
      const actionId = response.actionIdentifier;

      if (data?.type === 'prayer-reminder') {
        const scheduleId = data.scheduleId as string;
        const scheduledPrayer = useAppStore.getState().settings.prayerSchedule.find(p => p.id === scheduleId);

        if (actionId === 'BEGIN_PRAYER' || actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) {
          showLockScreen(
            data.scheduleName as string,
            scheduledPrayer?.selectedPrayerId,
            scheduleId,
            scheduledPrayer?.duration || 5
          );
        }
      }
    });

    // Foreground notification — show prayer lock screen automatically
    const subscription2 = addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data;
      if (data?.type === 'prayer-reminder') {
        const scheduleId = data.scheduleId as string;
        const scheduledPrayer = useAppStore.getState().settings.prayerSchedule.find(p => p.id === scheduleId);

        showLockScreen(
          data.scheduleName as string,
          scheduledPrayer?.selectedPrayerId,
          scheduleId,
          scheduledPrayer?.duration || 5
        );
      }
    });

    return () => {
      unsubscribePrayerCompleted();
      unsubscribePrayerDismissed();
      subscription1.remove();
      subscription2.remove();
    };
  }, []);

  // Load prayer schedule from database when user is authenticated
  useEffect(() => {
    const loadSchedule = async () => {
      if (user?.id) {
        await loadPrayerSchedule(user.id);
      }
    };

    loadSchedule();
  }, [user?.id]);

  // Resolve this account's onboarding state before the router acts on it.
  // Gated on authInitialized so a cold start with no stored session still
  // reaches 'ready' - otherwise index.tsx would spin waiting on a fetch that
  // never runs for a signed-out user.
  useEffect(() => {
    if (!authInitialized) {
      return;
    }

    if (user?.id) {
      hydrateOnboarding(user.id);
    } else {
      // Signed out: clear the previous account's flag so the next sign-in
      // re-reads it from the server rather than inheriting a stale true.
      // Nothing of the previous account may show to the next one, including
      // the apps it chose to pause on this phone.
      useAppStore.getState().resetUserData();
      void clearBlockedApps();
      useAppStore.setState({ isOnboarded: false, onboardingStatus: 'ready' });
    }
  }, [user?.id, authInitialized]);

  // Reschedule notifications whenever the prayer schedule changes. Gated on the
  // permission prompt having resolved so this is the only place that schedules;
  // doing it here and in the mount effect above ran two concurrent
  // cancel-then-schedule passes, which duplicated reminders.
  //
  // Through notificationScheduleFor, which is what honours the user's own
  // reminders preference. Passing settings.prayerSchedule straight in ignored
  // it: this effect re-runs on every schedule change, so switching reminders
  // off and then touching the schedule - editing a prayer, or adding a time
  // from Home - registered the whole schedule again behind the user's back.
  useEffect(() => {
    if (!notificationsGranted) {
      return;
    }

    syncPrayerScheduleItems(notificationScheduleFor(settings));
  }, [settings.prayerSchedule, settings.notificationsEnabled, notificationsGranted]);

  // Reschedule the app-blocking shields whenever the prayer schedule changes.
  // Deliberately independent of notificationsGranted: app blocking rests on its
  // own grant (Screen Time on iOS, overlay permission on Android), so denying
  // notifications must not also switch blocking off.
  useEffect(() => {
    if (Platform.OS === 'android') {
      updateUnifiedPrayerSchedule(settings.prayerSchedule);
    }
  }, [settings.prayerSchedule]);

  useShieldSync({
    authReady: authInitialized,
    userId: user?.id,
    loadedFor: scheduleLoadedFor,
    schedule: settings.prayerSchedule,
  });

  useActivePrayer(settings.prayerSchedule);

  // Handle deep links to open prayer lock screen
  useEffect(() => {
    const handleDeepLink = (url: string) => {
      const { hostname, queryParams } = Linking.parse(url);

      if (hostname === 'prayer-lock') {
        const scheduleName = (queryParams?.name as string) || 'Prayer Time';
        const scheduleId = queryParams?.id as string;
        const scheduledPrayer = useAppStore.getState().settings.prayerSchedule.find(p => p.id === scheduleId);

        showLockScreen(
          scheduleName,
          scheduledPrayer?.selectedPrayerId,
          scheduleId,
          scheduledPrayer?.duration || 5
        );
      }
    };

    const handleInitialUrl = async () => {
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) handleDeepLink(initialUrl);
    };

    handleInitialUrl();

    const subscription = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));
    return () => subscription.remove();
  }, [settings.prayerSchedule]);

  return (
    <GestureHandlerRootView style={styles.container}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="(modals)"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack>

      {/* Prayer Lock Screen - Shows when it's prayer time */}
      <PrayerLockScreen
        visible={isLockScreenVisible}
        onDismiss={hideLockScreen}
        onStartPrayer={() => {
          startSession();
          // The one prayer session screen. It lives under (modals) because that
          // is the route Home and the intercept screen already push, so both
          // ways into a prayer land on the same screen.
          router.push('/(modals)/active-prayer');
        }}
        scheduleName={currentScheduleName || undefined}
        duration={currentDuration}
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
