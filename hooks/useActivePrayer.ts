import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { getActivePrayer } from '@/services/iosScreenTime';
import { usePrayerStore } from '@/store/usePrayerStore';
import { PrayerScheduleItem } from '@/types';

/**
 * Shows the prayer lock screen whenever Sacred comes to the front while a
 * prayer is blocking apps, however it was opened.
 */
export function useActivePrayer(schedule: PrayerScheduleItem[]) {
    const check = useCallback(async () => {
        const active = await getActivePrayer();
        if (!active) {
            return;
        }
        const prayer = schedule.find((item) => item.id === active.scheduleId);
        usePrayerStore
            .getState()
            .showLockScreen(active.name, prayer?.selectedPrayerId, active.scheduleId, active.duration);
    }, [schedule]);

    useEffect(() => {
        void check();
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                void check();
            }
        });
        return () => subscription.remove();
    }, [check]);
}
