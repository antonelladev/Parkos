import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useState, useEffect } from 'react';
import { AppState } from 'react-native';
import { useFonts } from 'expo-font';
import { Inter_400Regular as Inter } from '@expo-google-fonts/inter/400Regular';
import { SpaceGrotesk_700Bold as Space } from '@expo-google-fonts/space-grotesk/700Bold';
import { JetBrainsMono_400Regular as Mono } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { auth } from '../src/auth';
import { Page, Problem, Session, Skeleton, useColors } from '../src/ui';
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Page>
      <Problem message="Algo falló en la app." retry={() => void retry()} />
    </Page>
  );
}
export default function Layout() {
  const [fonts, error] = useFonts({ Inter, Space, Mono }),
    [session, set] = useState<{ token: string; email: string }>(),
    t = useColors();
  useEffect(() => {
    const { data } = auth.onAuthStateChange((_, s) =>
      set({ token: s?.access_token ?? '', email: s?.user.email ?? '' }),
    );
    const updateRefresh = (state: string) => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    };
    updateRefresh(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', updateRefresh);
    return () => {
      subscription.remove();
      data.subscription.unsubscribe();
      void auth.stopAutoRefresh();
    };
  }, []);
  if (!session || (!fonts && !error)) return <Skeleton />;
  return (
    <Session.Provider value={session}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'none',
          contentStyle: { backgroundColor: t.bg },
        }}
      >
        <Stack.Protected guard={!session.token}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="registro" />
        </Stack.Protected>
        <Stack.Protected guard={!!session.token}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="place" />
          <Stack.Screen name="pass" />
        </Stack.Protected>
      </Stack>
    </Session.Provider>
  );
}
