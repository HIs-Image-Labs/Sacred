import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
  Share,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';
import { colors } from '@/constants/colors';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useAppSelection } from '@/hooks/useAppSelection';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { OptionSheet } from '@/components/settings/OptionSheet';
import {
  DAILY_GOAL_OPTIONS,
  MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS,
  MAX_GRACE_DAYS_OPTIONS,
  appStoreListingUrl,
  appStoreReviewUrl,
  buildShareMessage,
  formatDailyGoal,
  formatDayCount,
  formatPrayerCount,
  formatVersionLabel,
  isPlaceholderUrl,
} from '@/lib/settings';

/**
 * Links the owner still has to fill in.
 *
 * Nothing is published yet, so these deliberately hold a placeholder rather
 * than a guess at a future address: isPlaceholderUrl recognises the empty
 * string, so the rows that open them explain the page does not exist instead
 * of opening a 404 or, worse, doing nothing when tapped.
 */

/** TODO(owner): the published privacy policy, e.g. https://sacred.app/privacy */
const PRIVACY_POLICY_URL = '';

/** TODO(owner): the support or contact page, e.g. https://sacred.app/support */
const SUPPORT_URL = '';

/**
 * TODO(owner): the numeric Apple app id for com.eidos.sacred-mobile-app, as it
 * appears in App Store Connect (digits only, e.g. "6478123456"). Apple's review
 * and listing links cannot be built from the bundle identifier.
 */
const APP_STORE_APP_ID = '';

/** The bundle id, shown in About so a bug report can name the right build. */
const BUNDLE_IDENTIFIER = 'com.eidos.sacred-mobile-app';

interface SettingsRowProps {
  iconName: string;
  label: string;
  value?: string;
  onPress: () => void;
}

function SettingsRow({ iconName, label, value, onPress }: SettingsRowProps) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      // The current value belongs in the label: a screen reader reaches the
      // row before the value text, so without it the row announces as a
      // destination with no indication of what it is already set to.
      accessibilityLabel={value ? `${label}, currently ${value}` : label}
    >
      <View style={styles.rowIconContainer}>
        <Ionicons name={iconName as any} size={20} color={colors.text.secondary} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowRight}>
        {value && <Text style={styles.rowValue}>{value}</Text>}
        <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
      </View>
    </TouchableOpacity>
  );
}

interface SettingsToggleRowProps {
  iconName: string;
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

/**
 * A row whose whole width toggles, with no chevron — the chevron on a row that
 * went nowhere is what made eight of these rows read as navigation when they
 * did nothing at all.
 *
 * The Switch is decoration: it is taken out of the accessibility tree and out
 * of the touch path so the row announces and activates exactly once.
 */
function SettingsToggleRow({
  iconName,
  label,
  description,
  value,
  onValueChange,
}: SettingsToggleRowProps) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => onValueChange(!value)}
      activeOpacity={0.7}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
    >
      <View style={styles.rowIconContainer}>
        <Ionicons name={iconName as any} size={20} color={colors.text.secondary} />
      </View>
      <View style={styles.toggleLabels}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <View pointerEvents="none">
        <Switch
          value={value}
          onValueChange={onValueChange}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          trackColor={{ false: colors.border, true: colors.accent.primary }}
          thumbColor={colors.text.primary}
          ios_backgroundColor={colors.border}
        />
      </View>
    </TouchableOpacity>
  );
}

/** Which picker sheet is open, if any. */
type OpenPicker = 'dailyGoal' | 'maxGraceDays' | 'maxConsecutiveGraceDays' | null;

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, updateSettings } = useAppStore();
  const { signOut, user } = useAuthStore();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [openPicker, setOpenPicker] = useState<OpenPicker>(null);
  const [isAboutVisible, setIsAboutVisible] = useState(false);

  // Reflects the real iOS Screen Time selection, not a local list of app ids.
  const { label: appSelectionLabel, isBusy: isPickingApps, openPicker: openAppPicker } =
    useAppSelection();

  const versionLabel = formatVersionLabel(Constants.expoConfig?.version);
  const listingUrl = appStoreListingUrl(APP_STORE_APP_ID);

  /**
   * Saves one setting, passing the account so the store can write it through.
   *
   * The store applies the change optimistically and puts it back if the write
   * fails; all that is left here is to say so, because a silently reverted row
   * looks like a tap that did not register.
   */
  const persist = useCallback(
    async (patch: Parameters<typeof updateSettings>[0]) => {
      setOpenPicker(null);

      try {
        await updateSettings(patch, user?.id);
      } catch {
        Alert.alert('Not Saved', 'That change could not be saved. Please try again.');
      }
    },
    [updateSettings, user?.id]
  );

  /**
   * Opens a page that may not exist yet.
   *
   * A placeholder constant gets an explanation rather than a dead tap, and a
   * URL the OS refuses gets an error — between them the row always answers.
   */
  const openLink = async (url: string, title: string) => {
    if (isPlaceholderUrl(url)) {
      Alert.alert(
        title,
        `${title} is not published yet. It will open here as soon as the page is live.`
      );
      return;
    }

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(title, `Could not open ${title}. Please try again later.`);
    }
  };

  /**
   * Asks for a review through the system prompt, which Apple rate-limits and
   * may silently decline to show. The App Store listing is the fallback for
   * everywhere the prompt is unavailable; with no numeric app id there is no
   * listing either, so the row says that instead of pretending.
   */
  const handleRate = async () => {
    try {
      if (await StoreReview.isAvailableAsync()) {
        await StoreReview.requestReview();
        return;
      }
    } catch (error) {
      console.error('Error requesting a store review:', error);
    }

    const reviewUrl = appStoreReviewUrl(APP_STORE_APP_ID);
    if (!reviewUrl) {
      Alert.alert(
        'Rate the App',
        'Sacred is not on the App Store yet. Thank you for wanting to — it will be possible at launch.'
      );
      return;
    }

    await openLink(reviewUrl, 'Rate the App');
  };

  const handleShare = async () => {
    try {
      await Share.share(buildShareMessage(listingUrl));
    } catch (error) {
      console.error('Error sharing Sacred:', error);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            setIsSigningOut(true);
            await signOut();
            router.replace('/(onboarding)/welcome');
          } catch {
            Alert.alert('Error', 'Failed to sign out. Please try again.');
          } finally {
            setIsSigningOut(false);
          }
        },
      },
    ]);
  };

  const enabledPrayers = settings.prayerSchedule.filter((p) => p.enabled).length;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Settings</Text>

        {/* Pause Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Pause Settings</Text>
          <View style={styles.sectionGroup}>
            <SettingsRow
              iconName="apps-outline"
              label="Apps to Pause"
              value={isPickingApps ? 'Opening…' : appSelectionLabel}
              onPress={() => void openAppPicker()}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="flag-outline"
              label="Daily Goal"
              value={formatDailyGoal(settings.dailyGoal)}
              onPress={() => setOpenPicker('dailyGoal')}
            />
          </View>
        </View>

        {/* Prayer */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Prayer</Text>
          <View style={styles.sectionGroup}>
            <SettingsRow
              iconName="calendar-outline"
              label="Prayer Schedule"
              value={formatPrayerCount(enabledPrayers)}
              onPress={() => router.push('/(modals)/prayer-schedule')}
            />
            <View style={styles.separator} />
            <SettingsToggleRow
              iconName="notifications-outline"
              label="Prayer Reminders"
              description="A notification at each scheduled prayer time"
              value={settings.notificationsEnabled}
              onValueChange={(notificationsEnabled) => void persist({ notificationsEnabled })}
            />
          </View>
        </View>

        {/* Grace Days */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Grace Days</Text>
          <View style={styles.sectionGroup}>
            <SettingsToggleRow
              iconName="heart-outline"
              label="Grace Days"
              description="Keep a streak through a missed day"
              value={settings.graceDaysEnabled}
              onValueChange={(graceDaysEnabled) => void persist({ graceDaysEnabled })}
            />
            {/* The two limits mean nothing while grace days are off, so they are
                not shown rather than shown inert. */}
            {settings.graceDaysEnabled && (
              <>
                <View style={styles.separator} />
                <SettingsRow
                  iconName="calendar-clear-outline"
                  label="Grace Days a Month"
                  value={formatDayCount(settings.maxGraceDays)}
                  onPress={() => setOpenPicker('maxGraceDays')}
                />
                <View style={styles.separator} />
                <SettingsRow
                  iconName="repeat-outline"
                  label="Consecutive Grace Days"
                  value={formatDayCount(settings.maxConsecutiveGraceDays)}
                  onPress={() => setOpenPicker('maxConsecutiveGraceDays')}
                />
              </>
            )}
          </View>
        </View>

        {/* Account */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Account</Text>
          <View style={styles.sectionGroup}>
            {user && (
              <>
                <View style={styles.userRow}>
                  <View style={styles.rowIconContainer}>
                    <Ionicons name="person-circle-outline" size={20} color={colors.text.secondary} />
                  </View>
                  <View style={styles.userInfo}>
                    <Text style={styles.userEmail}>{user.email}</Text>
                    {user.user_metadata?.full_name && (
                      <Text style={styles.userName}>{user.user_metadata.full_name}</Text>
                    )}
                  </View>
                </View>
                <View style={styles.separator} />
              </>
            )}
            <SettingsRow
              iconName="lock-closed-outline"
              label="Privacy"
              onPress={() => void openLink(PRIVACY_POLICY_URL, 'Privacy')}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="help-circle-outline"
              label="Help & Support"
              onPress={() => void openLink(SUPPORT_URL, 'Help & Support')}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="log-out-outline"
              label={isSigningOut ? 'Signing out...' : 'Sign Out'}
              onPress={handleSignOut}
            />
          </View>
        </View>

        {/* About */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>About</Text>
          <View style={styles.sectionGroup}>
            <SettingsRow
              iconName="information-circle-outline"
              label="About Sacred"
              onPress={() => setIsAboutVisible(true)}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="star-outline"
              label="Rate the App"
              onPress={() => void handleRate()}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="share-outline"
              label="Share Sacred"
              onPress={() => void handleShare()}
            />
          </View>
        </View>

        {versionLabel && <Text style={styles.version}>{versionLabel}</Text>}
        <View style={{ height: 100 }} />
      </ScrollView>

      <OptionSheet
        isVisible={openPicker === 'dailyGoal'}
        title="Daily Goal"
        description="How many prayers you are aiming for each day."
        options={DAILY_GOAL_OPTIONS}
        selected={settings.dailyGoal}
        formatOption={formatDailyGoal}
        onSelect={(dailyGoal) => void persist({ dailyGoal })}
        onClose={() => setOpenPicker(null)}
      />

      <OptionSheet
        isVisible={openPicker === 'maxGraceDays'}
        title="Grace Days a Month"
        description="How many missed days a month your streak will forgive."
        options={MAX_GRACE_DAYS_OPTIONS}
        selected={settings.maxGraceDays}
        formatOption={formatDayCount}
        onSelect={(maxGraceDays) => void persist({ maxGraceDays })}
        onClose={() => setOpenPicker(null)}
      />

      <OptionSheet
        isVisible={openPicker === 'maxConsecutiveGraceDays'}
        title="Consecutive Grace Days"
        description="How many missed days in a row your streak will survive."
        options={MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS}
        selected={settings.maxConsecutiveGraceDays}
        formatOption={formatDayCount}
        onSelect={(maxConsecutiveGraceDays) => void persist({ maxConsecutiveGraceDays })}
        onClose={() => setOpenPicker(null)}
      />

      <BottomSheet
        isVisible={isAboutVisible}
        onClose={() => setIsAboutVisible(false)}
        snapPoint={0.42}
      >
        <Text style={styles.aboutTitle}>Sacred</Text>
        <Text style={styles.aboutBody}>
          Sacred pauses your most distracting apps at your scheduled prayer times, so the
          day has room to pray in.
        </Text>
        <View style={styles.aboutFacts}>
          {versionLabel && <Text style={styles.aboutFact}>{versionLabel}</Text>}
          <Text style={styles.aboutFact}>{BUNDLE_IDENTIFIER}</Text>
        </View>
        <TouchableOpacity
          style={styles.aboutDismiss}
          onPress={() => setIsAboutVisible(false)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Close About Sacred"
        >
          <Text style={styles.aboutDismissLabel}>Done</Text>
        </TouchableOpacity>
      </BottomSheet>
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
    fontSize: 32,
    fontWeight: '700',
    color: colors.text.primary,
    marginTop: 10,
    marginBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.text.tertiary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionGroup: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowIconContainer: {
    width: 28,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    color: colors.text.primary,
  },
  rowDescription: {
    fontSize: 13,
    color: colors.text.tertiary,
    marginTop: 2,
  },
  toggleLabels: {
    flex: 1,
    marginRight: 12,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowValue: {
    fontSize: 14,
    color: colors.text.tertiary,
  },
  separator: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginLeft: 56,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  userInfo: {
    flex: 1,
  },
  userEmail: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text.primary,
  },
  userName: {
    fontSize: 13,
    color: colors.text.tertiary,
    marginTop: 2,
  },
  version: {
    textAlign: 'center',
    color: colors.text.tertiary,
    fontSize: 12,
    marginBottom: 16,
  },
  aboutTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text.primary,
    marginTop: 8,
    marginBottom: 12,
  },
  aboutBody: {
    fontSize: 15,
    color: colors.text.secondary,
    lineHeight: 22,
  },
  aboutFacts: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    gap: 4,
  },
  aboutFact: {
    fontSize: 13,
    color: colors.text.tertiary,
  },
  aboutDismiss: {
    marginTop: 24,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutDismissLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text.primary,
  },
});
