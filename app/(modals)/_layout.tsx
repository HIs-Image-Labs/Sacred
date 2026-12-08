import { Stack } from 'expo-router';
import { colors } from '@/constants/colors';

export default function ModalsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: 'transparent' },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="intercept" />
      <Stack.Screen name="active-prayer" />
      <Stack.Screen name="prayer-complete" />
      {/*
        No "upgrade" screen: the premium paywall cannot take money yet, so the
        route redirects away instead of presenting. See the note at the top of
        app/(modals)/upgrade.tsx for what has to be built before it returns.
      */}
      <Stack.Screen name="prayer-schedule" />
      <Stack.Screen name="prayer-detail" />
      <Stack.Screen name="collection-detail" />
    </Stack>
  );
}
