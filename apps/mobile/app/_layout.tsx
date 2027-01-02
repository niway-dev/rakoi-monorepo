import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { SplashScreen, Stack, router, useSegments } from "expo-router";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import "react-native-reanimated";

import { MareaCurrencyProvider } from "@/components/marea/currency";
import { MareaI18nProvider } from "@/components/marea/i18n";
import { MareaProvider, useMarea } from "@/components/marea/theme";
import { useSession } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";

void SplashScreen.preventAutoHideAsync();

/** Screens for a task you finish or leave come up from below. */
const TASK = { animation: "slide_from_bottom" } as const;

function useProtectedRoute() {
  const { data: session, isPending } = useSession();
  const segments = useSegments();

  useEffect(() => {
    if (isPending) return;

    const inAuthGroup = segments[0] === "(auth)";
    const isAuthenticated = !!session?.user;

    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/sign-in");
    } else if (isAuthenticated && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [session, isPending, segments]);

  return !isPending;
}

function Navigation() {
  const { colors, scheme } = useMarea();
  const sessionReady = useProtectedRoute();
  const [fontsLoaded, fontsError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });
  // Without the font the app still works with the system one.
  const ready = sessionReady && (fontsLoaded || !!fontsError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{ ...base, colors: { ...base.colors, background: colors.page, card: colors.page } }}
    >
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="add" options={TASK} />
        <Stack.Screen name="bill/[billId]" options={TASK} />
        <Stack.Screen name="group/new" options={TASK} />
        <Stack.Screen name="group/[groupId]/new-expense" options={TASK} />
        <Stack.Screen name="group/[groupId]/expense/[expenseId]/edit" options={TASK} />
        <Stack.Screen name="group/[groupId]/summary" options={TASK} />
      </Stack>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <MareaProvider>
        <MareaI18nProvider>
          <MareaCurrencyProvider>
            <Navigation />
          </MareaCurrencyProvider>
        </MareaI18nProvider>
      </MareaProvider>
    </QueryClientProvider>
  );
}
