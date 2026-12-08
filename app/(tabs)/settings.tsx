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
import { OptionSheet } from '@/components/settings/OptionSheet';
import {
  DAILY_GOAL_OPTIONS,
  MAX_CONSECUTIVE_GRACE_DAYS_OPTIONS,
  MAX_GRACE_DAYS_OPTIONS,
  appStoreListingUrl,
  buildShareMessage,
  formatDailyGoal,
  formatDayCount,
  formatPrayerCount,
  formatVersionLabel,
  resolveRateAction,
} from '@/lib/settings';

/**
 * ============================================================================
 * THE ONE CONSTANT STILL WAITING ON THE OWNER
 * ============================================================================
 *
 * TODO(owner): the numeric Apple app id for com.eidos.sacred-mobile-app, as it
 * appears in App Store Connect (digits only, e.g. "6478123456"). Apple's review
 * and listing links cannot be built from the bundle identifier.
 *
 * Leaving it empty costs only the App Store fallback link. Apple's own review
 * prompt needs no app id, so Rate the App still works without it, and Share
 * Sacred simply shares no link — see resolveRateAction and buildShareMessage.
 *
 * The privacy policy and the support page used to be constants here too. They
 * are now screens inside the app (app/(modals)/privacy.tsx and help.tsx),
 * because an unpublished URL is a dead row and a support address nobody reads
 * is worse than none.
 */
const APP_STORE_APP_ID = '';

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
   * Opens the one external link left on this screen: an App Store URL built
   * from APP_STORE_APP_ID.
   *
   * No placeholder check is needed any more — appStoreListingUrl only builds a
   * URL from an all-digit id, so an unfilled or half-typed constant never
   * reaches here. A URL the OS refuses still gets an error, so the row always
   * answers.
   */
  const openExternalLink = async (url: string, title: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(title, `Could not open ${title}. Please try again later.`);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share(buildShareMessage(listingUrl));
    } catch (error) {
      console.error('Error sharing Sacred:', error);
    }
  };

  /**
   * Asks for a review the best way this build can.
   *
   * resolveRateAction decides; this only carries it out. Apple's prompt comes
   * first because it is the only route Apple endorses, and it is rate-limited
   * and may silently decline to appear — which is fine, since the alternative
   * routes are worse, not better. isAvailableAsync is also what returns false
   * on the Simulator, where neither the prompt nor a listing exists, and there
   * the row shares Sacred rather than apologising for itself.
   */
  const handleRate = async () => {
    let promptAvailable = false;
    try {
      promptAvailable = await StoreReview.isAvailableAsync();
    } catch (error) {
      console.error('Error checking for the store review prompt:', error);
    }

    const action = resolveRateAction({ promptAvailable, appStoreId: APP_STORE_APP_ID });

    switch (action.kind) {
      case 'prompt':
        try {
          await StoreReview.requestReview();
        } catch (error) {
          console.error('Error requesting a store review:', error);
        }
        return;
      case 'listing':
        await openExternalLink(action.url, 'Rate the App');
        return;
      case 'share':
        await handleShare();
        return;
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
              label="Privacy Policy"
              onPress={() => router.push('/(modals)/privacy')}
            />
            <View style={styles.separator} />
            <SettingsRow
              iconName="help-circle-outline"
              label="Help & Support"
              onPress={() => router.push('/(modals)/help')}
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
              onPress={() => router.push('/(modals)/about')}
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
});
