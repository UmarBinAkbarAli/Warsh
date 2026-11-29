import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { TextInput } from "react-native-paper";
import { useRouter } from "expo-router";
import { GoogleAuthButton } from "@components/GoogleAuthButton";
import { useAuth } from "@hooks/useAuth";
import { useAuthStore } from "@stores/authStore";
import { useOnboardingStore } from "@stores/onboardingStore";
import { getApiErrorMessage } from "@services/api";
import { addBreadcrumb, captureError } from "@services/sentry";
import { useT } from "@i18n/index";
import { trackLoginCompleted, trackSignupCompleted } from "@services/analytics";
import { Colors, FontSizes, Fonts, Radii, Spacing, WarshPalette, WarshAlpha } from "../constants/theme";

type LinkRequest = {
  email: string;
  linkToken: string;
};

type Props = {
  showDivider?: boolean;
};

export function GoogleAuthSection({ showDivider = false }: Props) {
  const router = useRouter();
  const t = useT();
  const { loginWithGoogle, linkGoogleAccount, applyPlacement } = useAuth();
  const {
    language,
    translationLanguage,
    goal,
    placementType,
    dailyGoalMinutes,
    dateOfBirth,
    setPendingGoogleIdToken,
  } = useOnboardingStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [linkRequest, setLinkRequest] = useState<LinkRequest | null>(null);
  const [password, setPassword] = useState("");
  const [linking, setLinking] = useState(false);

  const finishGoogleSession = useCallback(
    async (created: boolean) => {
      if (created) {
        await applyPlacement(placementType);
        if (!useAuthStore.getState().user?.isMinor) {
          trackSignupCompleted({
            goal: goal ?? "",
            level: "",
            placement: placementType ?? "BEGINNER",
            language: language ?? "en",
          });
        }
        router.replace("/(app)/(tabs)");
        return;
      }
      trackLoginCompleted();
      router.replace("/(app)");
    },
    [applyPlacement, goal, language, placementType, router],
  );

  const handleToken = useCallback(
    async (idToken: string) => {
      setLoading(true);
      setError("");
      try {
        const data = await loginWithGoogle(idToken, {
          nativeLanguage: language,
          translationLanguage,
          goal,
          dailyGoalMinutes,
          dateOfBirth: dateOfBirth || undefined,
        });
        await finishGoogleSession(Boolean(data.created));
      } catch (authError: any) {
        const responseData = authError?.response?.data;
        if (responseData?.code === "age_check_required") {
          // A new Google identity: the backend creates nothing until the
          // learner has answered the age-check step, which retries with this
          // same token (Pen section 21).
          setPendingGoogleIdToken(idToken);
          router.push("/(auth)/age-check");
        } else if (
          responseData?.code === "google_link_required" &&
          typeof responseData.linkToken === "string" &&
          typeof responseData.email === "string"
        ) {
          setPassword("");
          setLinkRequest({
            email: responseData.email,
            linkToken: responseData.linkToken,
          });
        } else {
          setError(
            getApiErrorMessage(authError, t("auth.googleError"), {
              unauthorizedMessage: t("auth.googleError"),
            }),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [
      dailyGoalMinutes,
      dateOfBirth,
      finishGoogleSession,
      goal,
      language,
      loginWithGoogle,
      router,
      setPendingGoogleIdToken,
      t,
      translationLanguage,
    ],
  );

  const handleProviderError = useCallback(
    (providerError: unknown) => {
      // Backing out of the Google account sheet is a choice, not a failure:
      // Play's pre-launch crawler did exactly that on 1.0.10 and filed a
      // High-priority Sentry issue. Leave a breadcrumb and clear the button.
      if (providerError instanceof Error && providerError.message === "google_sign_in_incomplete:cancelled") {
        addBreadcrumb("google_sign_in_cancelled", { platform: Platform.OS });
        setError("");
        return;
      }
      // No Google account on the device at all — sign-in found none to offer
      // and the create-account fallback came back empty too. That describes
      // the device, not a bug (Play's pre-launch emulators have no account and
      // filed WARSH-MOBILE-6 this way), so tell the learner what to do and keep
      // it out of the issue stream.
      if (
        providerError instanceof Error &&
        providerError.message === "google_sign_in_incomplete:noSavedCredentialFound"
      ) {
        addBreadcrumb("google_sign_in_no_account", { platform: Platform.OS });
        setError(t("auth.googleNoAccount"));
        return;
      }
      captureError(providerError, {
        source: "google_sign_in_provider",
        platform: Platform.OS,
      });
      setError(
        getApiErrorMessage(providerError, t("auth.googleError"), {
          unauthorizedMessage: t("auth.googleError"),
        }),
      );
    },
    [t],
  );

  async function confirmLink() {
    if (!linkRequest || !password) return;
    setLinking(true);
    setError("");
    try {
      await linkGoogleAccount(linkRequest.linkToken, password);
      setLinkRequest(null);
      setPassword("");
      await finishGoogleSession(false);
    } catch (linkError) {
      setError(getApiErrorMessage(linkError, t("auth.googleLinkWrongPassword")));
    } finally {
      setLinking(false);
    }
  }

  return (
    <>
      <View style={styles.section}>
        {showDivider ? (
          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>{t("auth.or")}</Text>
            <View style={styles.divider} />
          </View>
        ) : null}
        <GoogleAuthButton loading={loading} onToken={handleToken} onError={handleProviderError} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <Modal
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        visible={linkRequest !== null}
        animationType="fade"
        onRequestClose={() => !linking && setLinkRequest(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t("auth.googleLinkTitle")}</Text>
            <Text style={styles.modalBody}>
              {t("auth.googleLinkBody", { email: linkRequest?.email ?? "" })}
            </Text>
            <TextInput
              label={t("auth.password")}
              value={password}
              onChangeText={setPassword}
              mode="outlined"
              secureTextEntry
              autoCapitalize="none"
              autoFocus
              disabled={linking}
              style={styles.passwordInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                disabled={linking}
                onPress={() => setLinkRequest(null)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={linking || !password}
                onPress={() => void confirmLink()}
                style={[styles.linkButton, !password ? styles.disabledButton : null]}
              >
                {linking ? (
                  <ActivityIndicator size="small" color={WarshPalette.ink} />
                ) : (
                  <Text style={styles.linkText}>{t("auth.googleLinkAction")}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    width: "100%",
  },
  error: {
    color: Colors.text.danger,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xl,
    marginTop: Spacing.xxl,
    marginBottom: Spacing.xxl,
  },
  divider: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: WarshPalette.defaultCardBorder,
  },
  dividerText: {
    color: Colors.text.secondary,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.xl,
    backgroundColor: WarshAlpha.scrim,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    padding: Spacing.xl,
    gap: Spacing.md,
    borderRadius: Radii.md,
    backgroundColor: Colors.bg.surface,
    borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
  },
  modalTitle: {
    color: Colors.text.primary,
    fontFamily: Fonts.bold,
    fontSize: FontSizes.h2,
  },
  modalBody: {
    color: Colors.text.secondary,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: 21,
  },
  passwordInput: {
    backgroundColor: Colors.bg.surface,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: Spacing.sm,
  },
  cancelButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: Spacing.lg,
  },
  cancelText: {
    color: Colors.text.secondary,
    fontFamily: Fonts.semiBold,
  },
  linkButton: {
    minWidth: 118,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.lg,
    borderRadius: Radii.full,
    backgroundColor: WarshPalette.gold,
  },
  disabledButton: {
    opacity: 0.5,
  },
  linkText: {
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
  },
});
