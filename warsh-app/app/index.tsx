import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "@stores/authStore";
import { useSplashStore } from "@stores/splashStore";
import { attemptRestoreSignIn } from "@services/restoreCredentials";
import { WarshPalette } from "../constants/theme";

export default function Index() {
  const router = useRouter();
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const token = useAuthStore((s) => s.token);
  const setSession = useAuthStore((s) => s.setSession);
  // The splash itself is components/splash/SplashOverlay, above this route.
  // First launch: it asks us to wait until the logo has been written.
  const canRoute = useSplashStore((s) => s.canRoute);
  // Android Zero-Tap Sign-In: a device restored from backup or a phone
  // transfer has the user's restore key but no token. Try it once, silently,
  // before deciding where a signed-out launch goes.
  const [restoreChecked, setRestoreChecked] = useState(false);

  // Every signed-out user gets the same onboarding screen — first launch or
  // fiftieth (user decision 2026-08-16). The old `warsh_preview_seen` branch
  // that skipped straight to login is gone.
  useEffect(() => {
    if (!isHydrated || restoreChecked) return;
    if (token) {
      setRestoreChecked(true);
      return;
    }
    let cancelled = false;
    attemptRestoreSignIn()
      .then((session) => {
        if (session && !cancelled) setSession(session.user, session.token);
      })
      .finally(() => {
        if (!cancelled) setRestoreChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isHydrated]);

  useEffect(() => {
    if (!isHydrated || !canRoute || !restoreChecked) return;
    if (token) {
      router.replace("/(app)/(tabs)");
    } else {
      router.replace("/(auth)/auth-options");
    }
  }, [isHydrated, token, canRoute, restoreChecked]);

  return <View style={styles.container} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: WarshPalette.creamBg,
  },
});
