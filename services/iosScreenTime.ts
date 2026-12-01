import { NativeModules, Platform } from 'react-native';
import {
    BlockedAppSelection,
    BlockedAppSelectionResult,
    PrayerScheduleItem,
} from '@/types';

interface PrayerScreenTimeManager {
    requestScreenTimeAuthorization(): Promise<boolean>;
    checkScreenTimeAuthorization(): Promise<'notDetermined' | 'denied' | 'approved' | 'unknown'>;
    selectAppsToBlock(): Promise<BlockedAppSelectionResult>;
    getBlockedAppSelection(): Promise<BlockedAppSelection>;
    clearBlockedAppSelection(): Promise<BlockedAppSelection>;
    applyShield(appTokens: string[]): Promise<boolean>;
    // scheduleId-aware: marks schedule active in active_shields App Group dict
    setShieldActive(scheduleId: string): Promise<boolean>;
    // scheduleId-aware: only fully removes shields when all active_shields entries are completed/expired
    removeShield(scheduleId: string): Promise<boolean>;
    // Writes prayer_session_active flag to App Group so ShieldConfigurationExtension shows correct UI
    setPrayerSessionActive(active: boolean): Promise<boolean>;
    schedulePrayerShields(prayerSchedule: PrayerScheduleItem[]): Promise<boolean>;
    stopAllPrayerMonitoring(): Promise<boolean>;
}

const LINKING_ERROR =
    `The package 'PrayerScreenTimeManager' doesn't seem to be linked. Make sure: \n\n` +
    Platform.select({ ios: "- You have run 'pod install'\n", default: '' }) +
    '- You rebuilt the app after installing the package\n' +
    '- You ran "expo prebuild"\n' +
    '- You are not using Expo Go\n';

const nativeModule: PrayerScreenTimeManager | undefined =
    Platform.OS === 'ios' ? NativeModules.PrayerScreenTimeManager : undefined;

/**
 * Whether the Screen Time native module is present in this binary.
 *
 * Returns false on Android, in Expo Go, and in any development build that was
 * compiled before the native module was added. Callers should treat a false
 * result as "app blocking unavailable", not as an error: every exported
 * function below degrades quietly instead of throwing, so a missing module
 * cannot take down app startup.
 */
export function isScreenTimeAvailable(): boolean {
    return !!nativeModule;
}

let warnedUnavailable = false;

/**
 * Logs the linking diagnostic once per session rather than on every call, so a
 * build without the native module produces one actionable warning instead of a
 * stream of identical errors.
 */
function warnUnavailableOnce(): void {
    if (warnedUnavailable || Platform.OS !== 'ios') {
        return;
    }
    warnedUnavailable = true;
    console.warn(
        '⚠️ App blocking is unavailable in this build — ' +
        'Screen Time features will be skipped.\n' + LINKING_ERROR
    );
}

/**
 * Returns the native module, or undefined after emitting the one-time warning.
 */
function requireNativeModule(): PrayerScreenTimeManager | undefined {
    if (!nativeModule) {
        warnUnavailableOnce();
        return undefined;
    }
    return nativeModule;
}

/**
 * Check if Screen Time authorization is granted (iOS only)
 */
export async function checkScreenTimeAuthorization(): Promise<string> {
    if (Platform.OS !== 'ios') {
        return 'notApplicable';
    }

    const native = requireNativeModule();
    if (!native) {
        return 'unavailable';
    }

    try {
        return await native.checkScreenTimeAuthorization();
    } catch (error) {
        console.warn('Could not read Screen Time authorization status:', error);
        return 'unknown';
    }
}

/**
 * Request Screen Time authorization (iOS only)
 */
export async function requestScreenTimeAuthorization(): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        console.log('Screen Time only available on iOS');
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        const granted = await native.requestScreenTimeAuthorization();
        console.log(granted ? '✅ Screen Time authorized' : '❌ Screen Time denied');
        return granted;
    } catch (error) {
        console.warn('Screen Time authorization request failed:', error);
        return false;
    }
}

/** A selection summary describing "nothing chosen". */
export const EMPTY_APP_SELECTION: BlockedAppSelection = {
    applicationCount: 0,
    categoryCount: 0,
    webDomainCount: 0,
    hasSelection: false,
};

/** Total number of things the user picked, across apps, categories and sites. */
export function countSelectedItems(selection: BlockedAppSelection): number {
    return (
        selection.applicationCount +
        selection.categoryCount +
        selection.webDomainCount
    );
}

/**
 * Human-readable summary of a selection, e.g. "3 apps, 1 category".
 *
 * iOS hands back opaque tokens rather than app names, so a count is genuinely
 * all there is to show — there is no way to render "Instagram, TikTok".
 */
export function describeSelection(selection: BlockedAppSelection): string {
    if (!selection.hasSelection) {
        return 'Not set up';
    }

    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const parts: string[] = [];

    if (selection.applicationCount > 0) {
        parts.push(plural(selection.applicationCount, 'app'));
    }
    if (selection.categoryCount > 0) {
        parts.push(
            selection.categoryCount === 1
                ? '1 category'
                : `${selection.categoryCount} categories`
        );
    }
    if (selection.webDomainCount > 0) {
        parts.push(plural(selection.webDomainCount, 'site'));
    }

    return parts.join(', ');
}

/**
 * Open Apple's system app picker and persist whatever the user chooses (iOS only).
 *
 * The picker is rendered out-of-process by the system, which is why the app
 * can let someone shield Instagram without ever being told Instagram is
 * installed. Resolves with counts plus `cancelled` so callers can tell an
 * empty selection apart from a dismissed sheet.
 *
 * Throws when Screen Time has not been authorized yet, since the picker
 * cannot be presented without it — callers should request authorization first.
 */
export async function selectAppsToBlock(): Promise<BlockedAppSelectionResult> {
    const cancelled: BlockedAppSelectionResult = {
        ...EMPTY_APP_SELECTION,
        cancelled: true,
    };

    if (Platform.OS !== 'ios') {
        return cancelled;
    }

    const native = requireNativeModule();
    if (!native) {
        return cancelled;
    }

    return native.selectAppsToBlock();
}

/**
 * Read the stored app selection without showing any UI (iOS only).
 */
export async function getBlockedAppSelection(): Promise<BlockedAppSelection> {
    if (Platform.OS !== 'ios') {
        return EMPTY_APP_SELECTION;
    }

    const native = requireNativeModule();
    if (!native) {
        return EMPTY_APP_SELECTION;
    }

    try {
        return await native.getBlockedAppSelection();
    } catch (error) {
        console.warn('Could not read the blocked app selection:', error);
        return EMPTY_APP_SELECTION;
    }
}

/**
 * Forget the stored app selection (iOS only).
 *
 * With no selection stored the native layer shields everything during a prayer
 * window, so this is "pause my whole phone", not "pause nothing".
 */
export async function clearBlockedAppSelection(): Promise<BlockedAppSelection> {
    if (Platform.OS !== 'ios') {
        return EMPTY_APP_SELECTION;
    }

    const native = requireNativeModule();
    if (!native) {
        return EMPTY_APP_SELECTION;
    }

    try {
        return await native.clearBlockedAppSelection();
    } catch (error) {
        console.warn('Could not clear the blocked app selection:', error);
        return EMPTY_APP_SELECTION;
    }
}

/**
 * Apply shield to selected apps immediately (iOS only)
 */
export async function applyShield(appTokens: string[] = []): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        return await native.applyShield(appTokens);
    } catch (error) {
        console.warn('Could not apply the app shield:', error);
        return false;
    }
}

/**
 * Mark a schedule's shield as active in the App Group active_shields dict (iOS only)
 */
export async function setShieldActive(scheduleId: string): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        return await native.setShieldActive(scheduleId);
    } catch (error) {
        console.warn('Could not mark the shield active:', error);
        return false;
    }
}

/**
 * Remove shield for a completed schedule (iOS only).
 * Shields fully unblock only when all active_shields entries are completed or expired.
 */
export async function removeShield(scheduleId: string): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        return await native.removeShield(scheduleId);
    } catch (error) {
        // Logged loudly: a shield that fails to lift leaves apps blocked.
        console.error('Error removing shield:', error);
        return false;
    }
}

/**
 * Write prayer_session_active to App Group UserDefaults (iOS only).
 * ShieldConfigurationExtension reads this to show "Prayer in progress" vs "Time to Pray" UI.
 */
export async function setPrayerSessionActive(active: boolean): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        return await native.setPrayerSessionActive(active);
    } catch (error) {
        console.warn('Could not update the prayer session flag:', error);
        return false;
    }
}

/**
 * Schedule automatic shields for prayer times (iOS only)
 * This uses DeviceActivity to automatically shield apps at prayer times
 */
export async function schedulePrayerShields(
    prayerSchedule: PrayerScheduleItem[]
): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        console.log('Prayer shields scheduling only available on iOS');
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        const enabledPrayers = prayerSchedule.filter(p => p.enabled);
        console.log(`📅 Scheduling prayer shields for iOS: ${enabledPrayers.length} prayer(s)`);

        const success = await native.schedulePrayerShields(enabledPrayers);

        if (success) {
            console.log('✅ iOS prayer shields scheduled successfully');
        } else {
            console.warn('⚠️ iOS prayer shields were not scheduled');
        }

        return success;
    } catch (error) {
        console.warn('Could not schedule prayer shields:', error);
        return false;
    }
}

/**
 * Stop all prayer monitoring (iOS only)
 */
export async function stopPrayerMonitoring(): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        return false;
    }

    const native = requireNativeModule();
    if (!native) {
        return false;
    }

    try {
        return await native.stopAllPrayerMonitoring();
    } catch (error) {
        console.warn('Could not stop prayer monitoring:', error);
        return false;
    }
}

/**
 * Initialize iOS Screen Time integration
 * Call this on app startup
 */
export async function initializeIOSScreenTime(
    prayerSchedule: PrayerScheduleItem[]
): Promise<boolean> {
    if (Platform.OS !== 'ios') {
        console.log('Screen Time not available on this platform');
        return true;
    }

    if (!isScreenTimeAvailable()) {
        warnUnavailableOnce();
        return false;
    }

    try {
        // Check authorization status
        const authStatus = await checkScreenTimeAuthorization();

        if (authStatus === 'notDetermined') {
            console.log('⚠️ Screen Time not authorized. Requesting...');
            const granted = await requestScreenTimeAuthorization();
            if (!granted) {
                console.warn(
                    '❌ Screen Time authorization was not granted — app blocking is off. ' +
                    'Note that Screen Time cannot be authorized on the iOS Simulator; ' +
                    'use a physical device to test app blocking.'
                );
                return false;
            }
        } else if (authStatus === 'denied') {
            console.warn(
                '❌ Screen Time authorization previously denied — app blocking is off. ' +
                'It can be re-enabled in iOS Settings > Screen Time.'
            );
            return false;
        }

        // Schedule prayer shields
        const success = await schedulePrayerShields(prayerSchedule);

        if (success) {
            console.log('✅ iOS Screen Time initialized successfully');
        } else {
            console.warn('⚠️ iOS Screen Time initialized without shields');
        }

        return success;
    } catch (error) {
        console.warn('Could not initialize iOS Screen Time:', error);
        return false;
    }
}
