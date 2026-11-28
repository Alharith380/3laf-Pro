import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { useFonts, Tajawal_400Regular, Tajawal_500Medium, Tajawal_700Bold, Tajawal_800ExtraBold } from '@expo-google-fonts/tajawal';
import type { FontFamilyDefinition } from 'expo-font';
import { queryClient } from '@/shared/lib/query-client';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { ensureRTL } from '@/shared/i18n/rtl';
import { replayQueue } from '@/shared/offline/replay';
import { configureLocalNotifications } from '@/shared/notifications/local';
import { colors } from '@/shared/theme';

/**
 * IBM Plex Sans Arabic — the brand typeface. Multiple weights are grouped under a single
 * family name so `fontWeight` selects the right face (visual only; no logic change).
 */
const PLEX_ARABIC: FontFamilyDefinition[] = [
  {
    fontFamily: 'IBMPlexSansArabic',
    fontDefinitions: [
      { path: require('../../assets/fonts/IBMPlexSansArabic-400.ttf'), weight: '400' },
      { path: require('../../assets/fonts/IBMPlexSansArabic-500.ttf'), weight: '500' },
      { path: require('../../assets/fonts/IBMPlexSansArabic-600.ttf'), weight: '600' },
      { path: require('../../assets/fonts/IBMPlexSansArabic-700.ttf'), weight: '700' },
    ],
  },
];

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Tajawal_400Regular, Tajawal_500Medium, Tajawal_700Bold, Tajawal_800ExtraBold });
  const [plexLoaded, plexError] = useFonts(PLEX_ARABIC);
  const bootstrap = useAuthStore((state) => state.bootstrap);
  useEffect(() => {
    ensureRTL();
    configureLocalNotifications().catch(() => undefined);
    bootstrap();
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        bootstrap();
        replayQueue().then(() => queryClient.invalidateQueries()).catch(() => undefined);
      }
    });
    return unsubscribe;
  }, [bootstrap]);

  // Wait for the brand font, but never block the app if it fails to load (text falls back).
  if (!fontsLoaded || (!plexLoaded && !plexError)) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar barStyle="dark-content" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ivory } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(common)" />
        <Stack.Screen name="(field)" />
        <Stack.Screen name="(trader)" />
        <Stack.Screen name="(crusher)" />
        <Stack.Screen name="(farmer)" />
        <Stack.Screen name="(collector)" />
        <Stack.Screen name="(investor)" />
        <Stack.Screen name="pending-approval" />
        <Stack.Screen name="frozen" />
        <Stack.Screen name="rejected" />
      </Stack>
    </QueryClientProvider>
  );
}
