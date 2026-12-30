import '../i18n';

import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { useAuthStatus, useSessionUserId } from '../auth';
import { localDb, useLocalDatabase } from '../db';
import { useHealthImport } from '../health';
import { initSentry, Sentry } from '../lib/sentry';
import { useReminders, useReminderTap } from '../reminders';
import { useSync } from '../sync';
import { colors, radius, space } from '../theme/tokens';
import { EmptyState } from '../ui';
import { useWeekTarget } from '../weight';
import { useWidget } from '../widget';

initSentry();

/** The widget opens /add directly: the tabs are put under the sheet, to close it onto them. */
export const unstable_settings = { anchor: '(tabs)' };

const HOME = { signedOut: '/sign-in', onboarding: '/rate', ready: '/' } as const;

/** Bottom sheets: add, day, meal, entry, recipe ingredient. */
const SHEET = {
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.9],
  sheetGrabberVisible: true,
  sheetCornerRadius: radius.hero,
  contentStyle: { backgroundColor: colors.surface },
};
void SplashScreen.preventAutoHideAsync();

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const { t } = useTranslation();
  const authStatus = useAuthStatus();
  const userId = useSessionUserId();
  const databaseStatus = useLocalDatabase(localDb, userId);
  // Push and pull with the server while signed in (profile and target included).
  useSync(localDb, authStatus === 'ready' && databaseStatus === 'ready');
  // New weights of Apple Health, once the import is on.
  useHealthImport(localDb, userId, authStatus === 'ready' && databaseStatus === 'ready');
  // Target of the new week, at its first opening.
  useWeekTarget(localDb, userId, authStatus === 'ready' && databaseStatus === 'ready');
  // Reminders of the coming days, planned again at each change.
  useReminders(localDb, userId, authStatus, databaseStatus === 'ready');
  // What is left to eat, on the home screen.
  useWidget(localDb, userId, authStatus, databaseStatus === 'ready');
  // The splash screen stays up until fonts are loaded, the session is known and the local database
  // is migrated and belongs to the signed-in user.
  const ready =
    (fontsLoaded || fontError !== null) && authStatus !== 'loading' && databaseStatus !== 'loading';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // A reminder touched opens its screen, once the app can show it.
  useReminderTap(ready && authStatus === 'ready' && databaseStatus === 'ready');

  if (authStatus === 'loading' || !ready) return null;
  if (databaseStatus === 'error') {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.blocked}>
          <EmptyState message={t('common.localDataError')} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }
  // Where each state starts; any other group redirects there.
  const home = HOME[authStatus];

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        {/* Navigation guard: signed out → sign-in screens, signed in without a profile →
            onboarding, onboarded → the app. Signing in or out, finishing the onboarding or a
            revoked session switches group. */}
        <Stack screenOptions={{ headerShown: false, contentStyle: styles.content }}>
          <Stack.Protected guard={authStatus === 'ready'} redirectTo={home}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="add" options={SHEET} />
            <Stack.Screen name="day/[date]" options={SHEET} />
            <Stack.Screen name="meal/[type]" options={SHEET} />
            <Stack.Screen name="entry/[id]" options={SHEET} />
            <Stack.Screen name="food/[id]" options={SHEET} />
            <Stack.Screen name="quick-add" options={SHEET} />
            <Stack.Screen name="water" options={SHEET} />
            <Stack.Screen name="weigh-in" options={SHEET} />
            <Stack.Screen name="reminder/[kind]" options={SHEET} />
            <Stack.Screen name="goals/macros" options={SHEET} />
            <Stack.Screen name="goals/bonus" options={SHEET} />
            <Stack.Screen name="weight/measurement" options={SHEET} />
            <Stack.Screen name="weight/body" />
            <Stack.Screen name="weight/compare" />
            <Stack.Screen name="settings/account" />
            <Stack.Screen name="settings/delete-account" options={SHEET} />
            <Stack.Screen name="food/new" />
            <Stack.Screen name="recipes/index" />
            <Stack.Screen name="recipes/[id]" />
            <Stack.Screen name="recipes/edit" />
            <Stack.Screen name="recipes/ingredient" options={SHEET} />
            <Stack.Screen name="recipes/log" options={SHEET} />
            <Stack.Screen
              name="scan"
              options={{ presentation: 'fullScreenModal', contentStyle: styles.scan }}
            />
            <Stack.Screen
              name="weight/camera"
              options={{ presentation: 'fullScreenModal', contentStyle: styles.scan }}
            />
            <Stack.Screen
              name="weight/photo"
              options={{ presentation: 'fullScreenModal', contentStyle: styles.scan }}
            />
          </Stack.Protected>
          <Stack.Protected guard={authStatus === 'onboarding'} redirectTo={home}>
            <Stack.Screen name="(onboarding)" />
          </Stack.Protected>
          <Stack.Protected guard={authStatus === 'signedOut'} redirectTo={home}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);

const styles = StyleSheet.create({
  root: { flex: 1 },
  blocked: {
    flex: 1,
    justifyContent: 'center',
    padding: space[20],
    backgroundColor: colors.bg,
  },
  content: { backgroundColor: colors.bg },
  scan: { backgroundColor: colors.scanBackdrop },
});
