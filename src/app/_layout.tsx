import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Outfit_700Bold, Outfit_800ExtraBold } from '@expo-google-fonts/outfit';
import { useFonts } from 'expo-font';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { ErrorNotice, MembershipEndedNotice, NoMembershipNotice, OfflineNotice, RemovedNotice, SessionNotice } from '@/components/notices';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useOfflineAtStart } from '@/lib/offline';
import { totalStackedDays } from '@/lib/stack';
import { dayKey } from '@/lib/member-data';
import { StackProvider, useStacks } from '@/lib/stack-data';
import { MemberDataProvider, useMemberData } from '@/lib/store';
import { ViewModeProvider } from '@/lib/view-mode';

SplashScreen.preventAutoHideAsync();

const STARTUP_WAIT_MS = 6000;

/** Shown by Expo Router when a screen crashes. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ErrorNotice onRetry={retry} />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <MemberData />
    </AuthProvider>
  );
}

function MemberData() {
  const { user } = useAuth();
  // Load again once a session saved on the phone is confirmed over the network.
  const reloadKey = user?.saved ? 'saved' : 'live';
  return (
    <MemberDataProvider userId={user?.id ?? null} reloadKey={reloadKey}>
      <StackProvider userId={user?.id ?? null} reloadKey={reloadKey}>
        <ViewModeProvider key={user?.id ?? 'signed-out'} userId={user?.id ?? null}>
          <Navigator />
        </ViewModeProvider>
      </StackProvider>
    </MemberDataProvider>
  );
}

function Navigator() {
  const { user, loading, expired, clearExpired, signOut, recovering } = useAuth();
  const { data, loading: dataLoading } = useMemberData();
  const { all, current, loading: stacksLoading, membershipEnded, noMembership, removed } = useStacks();
  const { offline, retry, carryOn } = useOfflineAtStart();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
  });
  // On a weak connection the first loads can take a long time. After a few seconds, open with what
  // is saved on the phone and let the loads finish in the background, instead of keeping the splash up.
  // Member data only when the phone has a saved copy, so an onboarded member never sees onboarding again.
  const who = loading ? null : (user?.id ?? 'signed-out');
  const [waitedFor, setWaitedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!who) return;
    const timer = setTimeout(() => setWaitedFor(who), STARTUP_WAIT_MS);
    return () => clearTimeout(timer);
  }, [who]);
  const waitedLong = who !== null && waitedFor === who;
  const dataReady = !dataLoading || (waitedLong && data.onboarded);
  const stacksReady = !stacksLoading || waitedLong;
  const ready = !loading && dataReady && stacksReady && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (user && data.onboarded && offline) {
    const day = dayKey(new Date());
    const saved = (current?.tasks ?? []).map((t) => ({
      title: t.title,
      when: t.when,
      done: data.checkIns.some((c) => c.taskId === t.id && c.day === day),
    }));
    return <OfflineNotice saved={saved} onRetry={retry} onOpenToday={carryOn} />;
  }
  if (!user && expired) return <SessionNotice onLogin={clearExpired} />;
  if (user && removed) {
    return <RemovedNotice onSignOut={() => void signOut().catch(() => undefined)} />;
  }
  if (user && data.onboarded && membershipEnded) {
    return <MembershipEndedNotice stacks={all.length} days={totalStackedDays(all, data.checkIns)} />;
  }

  if (user && data.onboarded && noMembership) {
    return <NoMembershipNotice onSignOut={() => void signOut().catch(() => undefined)} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      {/* After a reset-password link, the new password comes first. */}
      <Stack.Protected guard={!!user && recovering}>
        <Stack.Screen name="reset-password" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!user && !recovering && !data.onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!!user && !recovering && data.onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="journal" />
        <Stack.Screen name="calendar" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="payment" />
        <Stack.Screen name="reflection-prompts" />
        <Stack.Screen name="check-in" />
        <Stack.Screen name="next-stack" />
        <Stack.Screen name="announcements" />
        <Stack.Screen name="chat/[peer]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="chat-reports" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="member-access" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
    </Stack>
  );
}
