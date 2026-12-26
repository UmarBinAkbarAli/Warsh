import * as Sentry from "@sentry/react-native";
import { initSentry } from "@services/sentry";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Component } from "react";
import { View, Text } from "react-native";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { WebShell } from "../components/WebShell";
import { AppUpdateBanner } from "../components/AppUpdateBanner";
import { SplashOverlay } from "../components/splash/SplashOverlay";
import { WarshPaperTheme } from "../constants/paperTheme";
import { Colors } from "../constants/theme";
import { useSplashStore } from "../stores/splashStore";

const sentryEnabled = initSentry();

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string; errorStack: string }
> {
  state = { hasError: false, errorMessage: "", errorStack: "" };
  static getDerivedStateFromError(error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? (error.stack ?? "") : "";
    return { hasError: true, errorMessage: msg, errorStack: stack };
  }
  componentDidCatch() {
    // Never leave the splash covering the error screen.
    useSplashStore.getState().finish();
  }
  render() {
    if (this.state.hasError) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: Colors.bg.primary,
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <Text
            style={{
              color: Colors.text.primary,
              fontSize: 18,
              fontWeight: "700",
              marginBottom: 8,
            }}
          >
            Something went wrong
          </Text>
          <Text
            style={{
              color: Colors.text.secondary,
              textAlign: "center",
              marginBottom: 16,
            }}
          >
            Please close and reopen the app.
          </Text>
          <Text
            style={{
              color: Colors.text.danger,
              fontSize: 12,
              fontFamily: "monospace",
              textAlign: "left",
            }}
            selectable
          >
            {this.state.errorMessage}
          </Text>
          <Text
            style={{
              color: Colors.text.muted,
              fontSize: 12,
              fontFamily: "monospace",
              textAlign: "left",
              marginTop: 8,
            }}
            selectable
          >
            {this.state.errorStack.slice(0, 400)}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    "Inter-Regular": require("../assets/fonts/Inter-Regular.ttf"),
    "Inter-Medium": require("../assets/fonts/Inter-Medium.ttf"),
    "Inter-SemiBold": require("../assets/fonts/Inter-SemiBold.ttf"),
    "Inter-Bold": require("../assets/fonts/Inter-Bold.ttf"),
    "Inter-Italic": require("../assets/fonts/Inter-Italic.ttf"),
    "CormorantGaramond-Regular": require("../assets/fonts/CormorantGaramond-Regular.ttf"),
    "CormorantGaramond-SemiBold": require("../assets/fonts/CormorantGaramond-SemiBold.ttf"),
    "CormorantGaramond-Bold": require("../assets/fonts/CormorantGaramond-Bold.ttf"),
    "Scheherazade New": require("../assets/fonts/ScheherazadeNew-Regular.ttf"),
    "Scheherazade New Bold": require("../assets/fonts/ScheherazadeNew-Bold.ttf"),
    "Scheherazade New SemiBold": require("../assets/fonts/ScheherazadeNew-SemiBold.ttf"),
    "Scheherazade New Medium": require("../assets/fonts/ScheherazadeNew-Medium.ttf"),
    // Quran reader text (Pen section 27): full Uthmani orthography and the
    // U+06DD ayah-end ornament, which Scheherazade New does not draw.
    "Amiri Quran": require("../assets/fonts/AmiriQuran-Regular.ttf"),
    // The Indo-Pak Mushaf (Pen section 28), which Warsh opens by default.
    "IndoPak Nastaleeq": require("../assets/fonts/IndoPakNastaleeq-Regular.ttf"),
  });

  if (fontError) {
    console.error("Failed to load custom fonts:", fontError);
  }

  const fontsSettled = fontsLoaded || Boolean(fontError);

  // The splash sits on top from the first frame, fonts or not, and leaves once
  // the first screen is ready underneath it.
  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg.primary }}>
      {fontsSettled ? (
        <ErrorBoundary>
          <SafeAreaProvider>
            <PaperProvider theme={WarshPaperTheme}>
              {/* Every screen is cream at the top except the You tab, which flips this while focused. */}
              <StatusBar style="dark" />
              <WebShell>
                <Stack screenOptions={{ headerShown: false }} />
              </WebShell>
              <AppUpdateBanner />
            </PaperProvider>
          </SafeAreaProvider>
        </ErrorBoundary>
      ) : null}
      <SplashOverlay appReady={fontsSettled} />
    </View>
  );
}

export default sentryEnabled ? Sentry.wrap(RootLayout) : RootLayout;
