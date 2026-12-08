import { useEffect } from 'react';
import { Platform } from 'react-native';
import { schedulePrayerShields, stopPrayerMonitoring } from '@/services/iosScreenTime';
import { PrayerScheduleItem } from '@/types';

interface ShieldSync {
    authReady: boolean;
    userId: string | undefined;
    /** Account whose schedule is currently in the store. */
    loadedFor: string | null;
    schedule: PrayerScheduleItem[];
}

/**
 * Keeps iOS blocking in step with the signed-in account's schedule. Until that
 * schedule loads, whatever iOS already has registered is left alone, so the
 * store's placeholder times never block anyone.
 */
export function useShieldSync({ authReady, userId, loadedFor, schedule }: ShieldSync) {
    useEffect(() => {
        if (Platform.OS !== 'ios' || !authReady) {
            return;
        }
        if (!userId) {
            void stopPrayerMonitoring();
        } else if (loadedFor === userId) {
            void schedulePrayerShields(schedule);
        }
    }, [authReady, userId, loadedFor, schedule]);
}
