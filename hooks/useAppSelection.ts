import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { BlockedAppSelection } from '@/types';
import {
    EMPTY_APP_SELECTION,
    checkScreenTimeAuthorization,
    clearBlockedAppSelection,
    countSelectedItems,
    describeSelection,
    isScreenTimeAvailable,
    requestScreenTimeAuthorization,
    schedulePrayerShields,
    selectAppsToBlock,
} from '@/services/iosScreenTime';
import { useAppStore } from '@/store/useAppStore';

export type AppSelectionSupport =
    | 'supported'
    | 'unsupported-platform'
    | 'unavailable-build';

/**
 * Drives the iOS system app picker and keeps the store in step with it.
 *
 * Screen Time authorization is requested on demand rather than at startup:
 * the picker cannot be presented without it, and asking at the moment someone
 * taps "Choose apps" is both clearer and far more likely to be granted.
 */
export function useAppSelection() {
    const selection = useAppStore((state) => state.appSelection);
    const setAppSelection = useAppStore((state) => state.setAppSelection);
    const refreshAppSelection = useAppStore((state) => state.refreshAppSelection);

    const [isBusy, setIsBusy] = useState(false);

    const support: AppSelectionSupport =
        Platform.OS !== 'ios'
            ? 'unsupported-platform'
            : isScreenTimeAvailable()
                ? 'supported'
                : 'unavailable-build';

    useEffect(() => {
        if (support !== 'supported') {
            return;
        }
        void refreshAppSelection();
    }, [support, refreshAppSelection]);

    const openPicker = useCallback(async (): Promise<BlockedAppSelection> => {
        if (support === 'unsupported-platform') {
            Alert.alert(
                'iOS only',
                'Choosing which apps to pause uses Apple Screen Time, which is only available on iPhone and iPad.'
            );
            return selection;
        }

        if (support === 'unavailable-build') {
            Alert.alert(
                'Not available in this build',
                'App pausing needs a development or production build of Sacred. It cannot run in Expo Go or on the Simulator.'
            );
            return selection;
        }

        setIsBusy(true);
        try {
            let status = await checkScreenTimeAuthorization();

            if (status === 'notDetermined') {
                const granted = await requestScreenTimeAuthorization();
                status = granted ? 'approved' : 'denied';
            }

            if (status !== 'approved') {
                Alert.alert(
                    'Screen Time access needed',
                    'Sacred pauses apps through Apple Screen Time. Turn it on in Settings to choose which apps to pause.',
                    [
                        { text: 'Not now', style: 'cancel' },
                        {
                            text: 'Open Settings',
                            onPress: () => {
                                void Linking.openSettings();
                            },
                        },
                    ]
                );
                return selection;
            }

            const result = await selectAppsToBlock();

            // Schedules registered before access was granted were refused.
            const { scheduleLoadedFor, settings } = useAppStore.getState();
            if (scheduleLoadedFor) {
                await schedulePrayerShields(settings.prayerSchedule);
            }

            if (result.cancelled) {
                // The native side still returns the stored selection on cancel,
                // so this keeps the UI truthful without treating it as a change.
                setAppSelection({
                    applicationCount: result.applicationCount,
                    categoryCount: result.categoryCount,
                    webDomainCount: result.webDomainCount,
                    hasSelection: result.hasSelection,
                });
                return selection;
            }

            const saved: BlockedAppSelection = {
                applicationCount: result.applicationCount,
                categoryCount: result.categoryCount,
                webDomainCount: result.webDomainCount,
                hasSelection: result.hasSelection,
            };
            setAppSelection(saved);
            return saved;
        } catch (error) {
            console.warn('Could not open the app picker:', error);
            Alert.alert(
                'Could not open the app list',
                'Something went wrong opening Apple’s app picker. Please try again.'
            );
            return selection;
        } finally {
            setIsBusy(false);
        }
    }, [selection, setAppSelection, support]);

    const clear = useCallback(async () => {
        setIsBusy(true);
        try {
            const cleared = await clearBlockedAppSelection();
            setAppSelection(cleared);
            return cleared;
        } finally {
            setIsBusy(false);
        }
    }, [setAppSelection]);

    return {
        selection,
        selectedCount: countSelectedItems(selection),
        label: describeSelection(selection),
        isBusy,
        support,
        isSupported: support === 'supported',
        openPicker,
        clear,
        refresh: refreshAppSelection,
    };
}

export { EMPTY_APP_SELECTION, describeSelection };
