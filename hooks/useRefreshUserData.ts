import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';

/** Re-reads the account's stats and today's prayers each time a screen is shown. */
export function useRefreshUserData() {
    const userId = useAuthStore((state) => state.user?.id);
    const loadUserData = useAppStore((state) => state.loadUserData);

    useFocusEffect(
        useCallback(() => {
            if (userId) {
                void loadUserData(userId);
            }
        }, [userId, loadUserData])
    );
}
