import { useEffect, useRef } from "react";
import { Stack, usePathname, useRouter, useSegments } from "expo-router";
import { AppState, Platform, useWindowDimensions, View } from "react-native";
import { useAuthStore } from "@stores/authStore";
import { WebAppSidebar } from "@components/WebAppSidebar";
import { webShellMode } from "@components/WebPage";
import { Colors } from "../../constants/theme";
import {
  addNotificationResponseListener,
  clearNotificationBadge,
  initReminders,
} from "@services/notifications";
import { setSentryUser, clearSentryUser } from "@services/sentry";
import { identifyUser, resetAnalytics, setAnalyticsSuppressed, track } from "@services/analytics";
import { ensureRestoreCredential } from "@services/restoreCredentials";
import { reportFirstEligibleSession, reportInstallAttribution } from "@services/installAttribution";
import api from "@services/api";

export default function AppLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const { width } = useWindowDimensions();
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const patchUser = useAuthStore((state) => state.patchUser);
  const responseListener = useRef<{ remove: () => void } | null>(null);

  useEffect(() => {
    if (isHydrated && !token) {
      router.replace("/(auth)/login");
    }
  }, [isHydrated, token]);

  // Age check for accounts created before it existed (Pen section 21).
  // `undefined` means this session was persisted before the field was in the
  // envelope, so refresh the profile once; `null` means the account has never
  // answered and must before anything else.
  const dateOfBirth = user?.dateOfBirth;
  useEffect(() => {
    if (!token || !user) return;
    if (dateOfBirth === undefined) {
      api
        .get("/api/auth/me")
        .then((response) => patchUser(response.data.data.user))
        .catch(() => {});
      return;
    }
    if (dateOfBirth === null) {
      router.replace({ pathname: "/(auth)/age-check", params: { mode: "existing" } });
    }
  }, [token, user?.id, dateOfBirth]);

  // Attach/detach error tracking + analytics identity on login/logout. Minors
  // get Sentry (no PII) but no analytics identity or events at all.
  useEffect(() => {
    if (token && user) {
      setSentryUser(user.id);
      const minor = user.isMinor !== false || !user.dateOfBirth;
      setAnalyticsSuppressed(minor);
      if (!minor) {
        identifyUser(user.id, { goal: user.goal, level: user.level, native_language: user.nativeLanguage });
        void reportInstallAttribution();
      }
    } else {
      clearSentryUser();
      resetAnalytics();
    }
  }, [token, user]);

  const screen = segments.join("/");
  useEffect(() => {
    if (!token || user?.isMinor !== false || !user.dateOfBirth) return;
    void reportFirstEligibleSession();
    track("app_session_started");
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") track("app_foregrounded");
    });
    return () => listener.remove();
  }, [token, user?.id, user?.isMinor, user?.dateOfBirth]);
  useEffect(() => {
    if (token && user?.isMinor === false && user.dateOfBirth) {
      track("screen_viewed", { screen });
    }
  }, [screen, token, user?.id, user?.isMinor, user?.dateOfBirth]);

  // Android restore key for Zero-Tap Sign-In: registered once per device
  // after sign-in (or on the first launch of a build that has it).
  useEffect(() => {
    if (!token || !user) return;
    void ensureRestoreCredential(user.id, token);
  }, [token, user?.id]);

  useEffect(() => {
    if (!token) return;

    // Keep reminders current once on login. The permission prompt itself
    // waits for the first finished lesson (see enableReminders).
    void initReminders().catch(() => {});

    // Clear badge when app opens
    void clearNotificationBadge();

    // Handle notification tap — deep link to the right screen
    addNotificationResponseListener((screen, wordId) => {
      track("notification_opened", { screen });
      if (screen === "learn") router.push("/(app)/(tabs)");
      else if (screen === "vocabulary" && wordId) {
        router.push({ pathname: "/(app)/vocabulary/word/[wordId]", params: { wordId } });
      } else if (screen === "vocabulary") router.push("/(app)/(tabs)/vocabulary");
      else if (screen === "milestones") router.push("/milestones" as any);
    }).then((listener) => {
      responseListener.current = listener;
    }).catch(() => {});

    return () => {
      responseListener.current?.remove();
      responseListener.current = null;
    };
  }, [token]);

  if (!isHydrated) return null;
  if (!token) return null;

  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="lessons/[chapterId]" />
      <Stack.Screen name="lessons/[lessonId]/play" />
      <Stack.Screen name="vocabulary/[topic]" />
      <Stack.Screen name="vocabulary/word/[wordId]" />
      <Stack.Screen name="vocabulary/review" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="manage-subscription" />
      <Stack.Screen name="paywall" />
      <Stack.Screen name="tadabbur" />
      <Stack.Screen name="milestones" />
      <Stack.Screen name="milestone-celebration" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="streak-detail" />
      <Stack.Screen name="surah-celebration" />
      <Stack.Screen name="vocabulary/my-words" />
      <Stack.Screen name="vocabulary/search" />
      <Stack.Screen name="chapters" />
      <Stack.Screen name="change-password" />
      <Stack.Screen name="share-stats" />
    </Stack>
  );

  const isFocusedExperience =
    pathname.includes("/play") ||
    pathname.includes("/review") ||
    pathname.includes("celebration") ||
    pathname.includes("/paywall");
  // Web shell by width (design system › Web layout): phone tab bar below
  // 768px, icon rail to 1023px, full sidebar from 1024px. Focus screens get no shell.
  const shell = webShellMode(width);

  if (shell === "phone" || isFocusedExperience) return stack;

  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        backgroundColor: Colors.bg.primary,
      }}
    >
      <WebAppSidebar compact={shell === "rail"} />
      <View style={{ flex: 1, minWidth: 0 }}>{stack}</View>
    </View>
  );
}
