import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { Colors, FontSizes, Fonts, LineHeights, Radii, Spacing, WarshPalette, WarshAlpha } from "../../constants/theme";
import api, { WEB_BASE_URL, updateUserProfile, deleteAccount } from "@services/api";
import { useAuthStore } from "@stores/authStore";
import { useAuth } from "@hooks/useAuth";
import {
  requestNotificationPermission,
  enableReminders,
  cancelAllNotifications,
} from "@services/notifications";
import { isSentrySmokeTestEnabled, sendSentrySmokeTest } from "@services/sentry";
import { track, trackCommitmentSet } from "@services/analytics";
import { DAILY_UNIT_MINUTES, STREAK_GOAL_OPTIONS } from "../../constants/commitment";
import { useT } from "@i18n/index";
import { BottomSheetModal } from "@components/BottomSheetModal";
import { ConfirmDialog } from "@components/ConfirmDialog";
import { DialogHeader, useWebDialog } from "@components/WebDialog";
import { type AppLanguage } from "@services/language";
import { ScreenHeader } from "@components/ScreenHeader";
import { useWebLayout, useWebPageStyle } from "@components/WebPage";

// AsyncStorage keys for local preferences
const PREFS_KEY = "warsh_settings";
// Also written/read from app/(app)/(tabs)/index.tsx's onboarding checklist —
// keep this literal in sync if it ever changes.
const ONBOARDING_LANG_TOUCHED_KEY = "warsh_onboarding_meaning_lang_set";

const appVersion =
  Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? "";
const appBuildVersion = Application.nativeBuildVersion;
const displayedAppVersion = appBuildVersion
  ? appVersion
    ? `${appVersion} (${appBuildVersion})`
    : appBuildVersion
  : appVersion;

interface Prefs {
  dailyReminderEnabled: boolean;
  streakRiskEnabled: boolean;
  wordOfDayEnabled: boolean;
  milestoneEnabled: boolean;
  audioEnabled: boolean;
  autoPlayEnabled: boolean;
  hapticsEnabled: boolean;
  srsAudioEnabled: boolean;
  srsDailyLimit: number;
}

const DEFAULT_PREFS: Prefs = {
  dailyReminderEnabled: true,
  streakRiskEnabled: true,
  wordOfDayEnabled: true,
  milestoneEnabled: true,
  audioEnabled: true,
  autoPlayEnabled: true,
  hapticsEnabled: true,
  srsAudioEnabled: true,
  srsDailyLimit: 20,
};

async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_PREFS, ...saved,
      wordOfDayEnabled: saved.wordOfDayEnabled ?? saved.dailyReminderEnabled ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function savePrefs(prefs: Prefs): Promise<void> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

// ─── components ──────────────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

function SettingRow({
  icon,
  label,
  sublabel,
  right,
  onPress,
  danger,
  showChevron,
}: {
  icon?: string;
  label: string;
  sublabel?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
  showChevron?: boolean;
}) {
  const inner = (
    <View style={styles.row}>
      {icon ? (
        <View style={styles.rowIcon}>
          <Ionicons name={icon as any} size={18} color={danger ? WarshPalette.wrongText : WarshPalette.sage} />
        </View>
      ) : null}
      <View style={styles.rowLabel}>
        <Text style={[styles.rowText, danger ? styles.dangerText : null]}>{label}</Text>
        {sublabel ? <Text style={styles.rowSub}>{sublabel}</Text> : null}
      </View>
      {right ?? null}
      {showChevron ? <Ionicons name="chevron-forward" size={16} color={WarshPalette.subtleBrown} /> : null}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {inner}
      </TouchableOpacity>
    );
  }
  return inner;
}

function OptionPicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: number; label: string }[];
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.optionPicker}>
      <View>
        <Text style={styles.rowText}>{label}</Text>
      </View>
      <View style={styles.optionPills}>
        {options.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.pill, value === opt.value ? styles.pillSelected : null]}
            onPress={() => onChange(opt.value)}
          >
            <Text style={[styles.pillText, value === opt.value ? styles.pillTextSelected : null]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const dialog = useWebDialog();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Log out moved here from the You tab (You redesign, 2026-10-22).
  const [confirmLogout, setConfirmLogout] = useState(false);
  const { logout } = useAuth();
  const insets = useSafeAreaInsets();
  // A Reading page on web (design system › Web layout). Settings sits in the
  // sidebar as a top-level page, so it gets no back chevron there.
  const webLayout = useWebLayout();
  const readingStyle = useWebPageStyle("reading");
  const router = useRouter();
  const clearSession = useAuthStore((s) => s.clearSession);
  const user = useAuthStore((s) => s.user);
  const patchUser = useAuthStore((s) => s.patchUser);
  const t = useT();

  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [streakGoalDays, setStreakGoalDays] = useState<number | null>(null);

  function openExternalUrl(url: string) {
    void Linking.openURL(url).catch(() => {
      Alert.alert(t("settings.errorTitle"), "Could not open this link. Please try again.");
    });
  }
  const [saving, setSaving] = useState(false);
  const [languageSheet, setLanguageSheet] = useState<"app" | "translation" | null>(null);
  const [languageSaving, setLanguageSaving] = useState(false);
  const sentrySmokeTestEnabled = isSentrySmokeTestEnabled();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const scrollViewRef = useRef<ScrollView>(null);

  useFocusEffect(
    useCallback(() => {
      loadPrefs().then(setPrefs);
      api.get("/api/progress")
        .then((res) => {
          const d = res.data.data;
          setStreakGoalDays(d.streakGoalDays ?? null);
        })
        .catch(() => {});

      if (open === "meaningLanguage") {
        setLanguageSheet("translation");
      }
    }, [open])
  );

  const NOTIFICATION_PREFS: (keyof Prefs)[] = ["dailyReminderEnabled", "streakRiskEnabled", "wordOfDayEnabled", "milestoneEnabled"];

  async function updatePref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    await savePrefs(updated);
    track("setting_changed", { setting: key, value });

    // Re-schedule notifications whenever a notification pref changes
    if (NOTIFICATION_PREFS.includes(key as keyof Prefs)) {
      if (value) await requestNotificationPermission();
      await enableReminders({ ask: false }).catch(() => {});
    }
  }

  async function changeStreakGoal(days: number) {
    if (saving) return;
    const previous = streakGoalDays;
    setStreakGoalDays(days);
    setSaving(true);
    try {
      await updateUserProfile({ streakGoalDays: days });
      trackCommitmentSet(days, "settings");
    } catch {
      setStreakGoalDays(previous);
    } finally {
      setSaving(false);
    }
  }

  async function changeLanguage(value: AppLanguage) {
    if (!languageSheet || languageSaving) return;
    const field = languageSheet === "app" ? "nativeLanguage" : "translationLanguage";
    const previous = user?.[field] as string | undefined;
    setLanguageSaving(true);
    patchUser({ [field]: value });
    try {
      await updateUserProfile({ [field]: value });
      if (languageSheet === "translation" && user?.id) {
        await AsyncStorage.setItem(`${ONBOARDING_LANG_TOUCHED_KEY}_${user.id}`, "1");
      }
      // Reminder copy and the Android channel name follow the interface
      // language, so rebuild the schedules instead of waiting for next launch.
      if (languageSheet === "app") {
        void enableReminders({ ask: false }).catch(() => {});
      }
      setLanguageSheet(null);
    } catch {
      patchUser({ [field]: previous });
      Alert.alert(t("settings.errorTitle"), t("settings.languageSaveError"));
    } finally {
      setLanguageSaving(false);
    }
  }

  function handleDeleteAccount() {
    setConfirmDelete(true);
  }

  async function confirmDeleteAccount() {
    setDeleting(true);
    try {
      await deleteAccount();
      await cancelAllNotifications();
      await clearSession();
    } catch {
      setConfirmDelete(false);
      Alert.alert(t("settings.errorTitle"), t("settings.deleteAccountError"));
    } finally {
      setDeleting(false);
    }
  }


  async function handleSentrySmokeTest() {
    try {
      const eventId = await sendSentrySmokeTest({ screen: "settings" });
      if (eventId) {
        Alert.alert(t("settings.sentrySent"), `Event ID: ${eventId}`);
      } else {
        Alert.alert(t("settings.sentryDisabled"), t("settings.sentryDisabledBody"));
      }
    } catch {
      Alert.alert(t("settings.sentryFailed"), t("settings.sentryFailedBody"));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title={t("settings.title")}
        showBack={!webLayout.isWeb}
        style={webLayout.isWeb ? [readingStyle, styles.webHeaderRow] : null}
      />

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[styles.content, webLayout.isWeb && readingStyle]}
      >

        {/* App language is hidden (owner, 2026-10-30); only meanings are chosen here.
            Accounts already set to Urdu keep their Urdu interface. */}
        <SectionHeader title={t("settings.languageContent")} />
        <View style={styles.card}>
          <SettingRow
            icon="book-outline"
            label={t("settings.meaningLanguage")}
            sublabel={`${t("settings.meaningLanguageSub")} · ${(user?.translationLanguage ?? user?.nativeLanguage) === "ur" ? t("language.urdu") : t("language.english")}`}
            onPress={() => setLanguageSheet("translation")}
            showChevron
          />
        </View>

        {/* Notifications */}
        <SectionHeader title={t("settings.notifications")} />
        <View style={styles.card}>
          <SettingRow
            icon="notifications-outline"
            label={t("settings.dailyReminder")}
            sublabel={t("settings.dailyReminderSub")}
            right={
              <Switch
                value={prefs.dailyReminderEnabled}
                onValueChange={(v) => updatePref("dailyReminderEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="shield-outline"
            label={t("settings.streakRisk")}
            sublabel={t("settings.streakRiskSub")}
            right={
              <Switch
                value={prefs.streakRiskEnabled}
                onValueChange={(v) => updatePref("streakRiskEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="book-outline"
            label={t("settings.wordOfDay")}
            sublabel={t("settings.wordOfDaySub")}
            right={
              <Switch
                accessibilityLabel={t("settings.wordOfDay")}
                value={prefs.wordOfDayEnabled}
                onValueChange={(v) => updatePref("wordOfDayEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="trophy-outline"
            label={t("settings.milestones")}
            sublabel={t("settings.milestonesSub")}
            right={
              <Switch
                value={prefs.milestoneEnabled}
                onValueChange={(v) => updatePref("milestoneEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
        </View>

        {/* Audio */}
        <SectionHeader title={t("settings.audio")} />
        <View style={styles.card}>
          <SettingRow
            icon="volume-medium-outline"
            label={t("settings.audioPlayback")}
            sublabel={t("settings.audioPlaybackSub")}
            right={
              <Switch
                value={prefs.audioEnabled}
                onValueChange={(v) => updatePref("audioEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="play-circle-outline"
            label={t("settings.autoPlayReviews")}
            sublabel={t("settings.autoPlayReviewsSub")}
            right={
              <Switch
                value={prefs.srsAudioEnabled}
                onValueChange={(v) => updatePref("srsAudioEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
          <View style={styles.divider} />
          <SettingRow
            icon="phone-portrait-outline"
            label={t("settings.haptics")}
            sublabel={t("settings.hapticsSub")}
            right={
              <Switch
                value={prefs.hapticsEnabled}
                onValueChange={(v) => updatePref("hapticsEnabled", v)}
                trackColor={{ true: WarshPalette.sage, false: WarshPalette.cream }}
                thumbColor={WarshPalette.white}
              />
            }
          />
        </View>

        {/* Vocabulary (SRS) */}
        <SectionHeader title={t("settings.vocabReview")} />
        <View style={styles.card}>
          <OptionPicker
            label={t("settings.dailyReviewLimit")}
            options={[
              { value: 5, label: "5" },
              { value: 10, label: "10" },
              { value: 20, label: "20" },
              { value: 30, label: "30" },
            ]}
            value={prefs.srsDailyLimit}
            onChange={(v) => updatePref("srsDailyLimit", v)}
          />
        </View>

        {/* Commitment: the daily unit is fixed at one lesson (informational);
            the streak goal in days is the one number the learner chooses. */}
        <SectionHeader title={t("settings.commitment")} />
        <View style={styles.card}>
          <SettingRow
            icon="book-outline"
            label={t("settings.commitmentDailyUnit")}
            sublabel={t("settings.commitmentDailyUnitHint", { minutes: DAILY_UNIT_MINUTES })}
          />
          <View style={styles.divider} />
          <OptionPicker
            label={t("settings.commitmentKeepGoing")}
            options={STREAK_GOAL_OPTIONS.map((days) => ({
              value: days,
              label: t("settings.streakGoalDays", { days }),
            }))}
            value={streakGoalDays}
            onChange={changeStreakGoal}
          />
        </View>
        <Text style={styles.sectionFootnote}>{t("settings.commitmentFootnote")}</Text>

        {/* Support */}
        <SectionHeader title={t("settings.support")} />
        <View style={styles.card}>
          <SettingRow
            icon="help-circle-outline"
            label={t("settings.helpFaq")}
            onPress={() => { track("help_opened", { source: "settings" }); openExternalUrl(`${WEB_BASE_URL}/help`); }}
            showChevron
          />
          <View style={styles.divider} />
          <SettingRow
            icon="chatbubble-outline"
            label={t("settings.sendFeedback")}
            onPress={() => openExternalUrl("mailto:support@warsh.app?subject=Warsh%20feedback")}
            showChevron
          />
        </View>

        {sentrySmokeTestEnabled ? (
          <>
            <SectionHeader title={t("settings.diagnostics")} />
            <View style={styles.card}>
              <SettingRow
                icon="bug-outline"
                label={t("settings.sentryTest")}
                sublabel={t("settings.sentryTestSub")}
                onPress={handleSentrySmokeTest}
                showChevron
              />
            </View>
          </>
        ) : null}

        {/* Legal */}
        <SectionHeader title={t("settings.legal")} />
        <View style={styles.card}>
          <SettingRow
            icon="document-text-outline"
            label={t("settings.privacy")}
            onPress={() => openExternalUrl(`${WEB_BASE_URL}/privacy`)}
            showChevron
          />
          <View style={styles.divider} />
          <SettingRow
            icon="document-outline"
            label={t("settings.terms")}
            onPress={() => openExternalUrl(`${WEB_BASE_URL}/terms`)}
            showChevron
          />
        </View>

        {/* About */}
        <SectionHeader title={t("settings.about")} />
        <View style={styles.card}>
          <SettingRow
            icon="information-circle-outline"
            label={t("settings.aboutApp")}
            sublabel={t("settings.aboutSub")}
          />
          <View style={styles.divider} />
          <SettingRow
            icon="code-outline"
            label={t("settings.version")}
            right={<Text style={styles.versionText}>{displayedAppVersion}</Text>}
          />
        </View>

        {/* Account */}
        <SectionHeader title={t("settings.account")} />
        <View style={styles.card}>
          <SettingRow
            icon="card-outline"
            label={t("settings.manageSubscription")}
            sublabel={t("settings.manageSubscriptionSub")}
            onPress={() => router.push("/(app)/manage-subscription")}
            showChevron
          />
          <View style={styles.divider} />
          {user?.hasPassword !== false ? (
            <>
              <SettingRow
                icon="lock-closed-outline"
                label={t("settings.changePassword")}
                onPress={() => router.push("/(app)/change-password")}
                showChevron
              />
              <View style={styles.divider} />
            </>
          ) : null}
          <SettingRow
            icon="log-out-outline"
            label={t("profile.logOut")}
            onPress={() => setConfirmLogout(true)}
            showChevron
          />
          <View style={styles.divider} />
          <SettingRow
            icon="trash-outline"
            label={t("settings.deleteAccount")}
            sublabel={t("settings.deleteAccountSub")}
            onPress={handleDeleteAccount}
            danger
            showChevron
          />
        </View>

        <View style={{ height: Spacing.xl * 2 }} />
      </ScrollView>

      <BottomSheetModal
        visible={languageSheet !== null}
        onClose={() => setLanguageSheet(null)}
        dismissible={!languageSaving}
        scrimStyle={styles.sheetScrim}
        sheetStyle={[styles.languageSheet, { paddingBottom: insets.bottom + Spacing.lg }]}
      >
          {dialog ? (
            <DialogHeader
              eyebrow={t("settings.languageContent")}
              title={languageSheet === "app" ? t("settings.chooseAppLanguage") : t("settings.chooseMeaningLanguage")}
              onClose={() => setLanguageSheet(null)}
              closeDisabled={languageSaving}
            />
          ) : null}
          <View style={styles.languageSheetBody}>
            {dialog ? null : <>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetEyebrow}>{t("settings.languageContent")}</Text>
                <Text style={styles.sheetTitle}>
                  {languageSheet === "app" ? t("settings.chooseAppLanguage") : t("settings.chooseMeaningLanguage")}
                </Text>
              </View>
              {languageSaving ? <ActivityIndicator color={WarshPalette.gold} /> : null}
            </View>
            </>}
            {(["ur", "en"] as AppLanguage[]).map((value) => {
              const current = languageSheet === "app"
                ? user?.nativeLanguage
                : user?.translationLanguage ?? user?.nativeLanguage;
              const selected = current === value;
              return (
                <TouchableOpacity
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: languageSaving }}
                  disabled={languageSaving}
                  activeOpacity={0.8}
                  onPress={() => changeLanguage(value)}
                  style={[styles.languageChoice, selected ? styles.languageChoiceSelected : null]}
                >
                  <View style={[styles.choiceIcon, selected ? styles.choiceIconSelected : null]}>
                    <Ionicons name={selected ? "checkmark" : "book-outline"} size={21} color={selected ? WarshPalette.white : WarshPalette.subtleBrown} />
                  </View>
                  <View style={styles.choiceCopy}>
                    <Text style={[styles.choiceTitle, selected ? styles.choiceTitleSelected : null]}>
                      {value === "ur" ? t("language.urdu") : t("language.english")}
                    </Text>
                    <Text style={[styles.choiceBody, selected ? styles.choiceBodySelected : null]}>
                      {languageSheet === "app"
                        ? t("settings.appLanguageSub")
                        : value === "ur" ? t("language.meaningsUrdu") : t("language.meaningsEnglish")}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
      </BottomSheetModal>
      <ConfirmDialog
        visible={confirmLogout}
        title={t("profile.logOutConfirmTitle")}
        body={t("profile.logOutConfirmBody")}
        confirmLabel={t("profile.logOut")}
        cancelLabel={t("profile.logOutStay")}
        icon="log-out-outline"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
      />
      <ConfirmDialog
        visible={confirmDelete}
        title={t("settings.deleteAccountTitle")}
        body={t("settings.deleteAccountBody")}
        confirmLabel={t("settings.deleteAccountConfirm")}
        cancelLabel={t("settings.keepAccount")}
        destructive
        icon="trash-outline"
        loading={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void confirmDeleteAccount()}
      >
        {Platform.OS === "android" ? (
          <View style={styles.deleteNote}>
            <Ionicons name="information-circle-outline" size={20} color={WarshPalette.goldText} />
            <Text style={styles.deleteNoteText}>
              {t("settings.deletePlayNote")}{" "}
              <Text
                accessibilityRole="link"
                style={styles.deleteNoteLink}
                onPress={() => void Linking.openURL("https://play.google.com/store/account/subscriptions").catch(() => {})}
              >
                {t("settings.deletePlayLink")}
              </Text>
            </Text>
          </View>
        ) : null}
      </ConfirmDialog>
    </View>
  );
}

const styles = StyleSheet.create({
  deleteNote: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    paddingVertical: Spacing.md,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: WarshPalette.cream,
    backgroundColor: WarshPalette.highlightBgSoft,
  },
  deleteNoteText: {
    flex: 1,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: 20,
  },
  deleteNoteLink: { color: WarshPalette.goldText, fontFamily: Fonts.semiBold },
  screen: { flex: 1, backgroundColor: Colors.bg.primary },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: WarshPalette.parchmentCardBorder,
  },
  backBtn: {
    color: WarshPalette.goldText, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyL, width: 60,
  },
  headerTitle: {
    color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.h2,
  },

  content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.md },
  webHeaderRow: {
    borderBottomWidth: 0,
    paddingTop: 36,
  },
  languageIntro: {
    color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption, lineHeight: LineHeights.caption,
    marginBottom: Spacing.sm, marginHorizontal: 4,
  },
  languageSummary: {
    flexDirection: "row", alignItems: "center", gap: Spacing.sm,
    marginTop: Spacing.md, padding: Spacing.md,
    borderRadius: Radii.md, backgroundColor: WarshPalette.navy,
  },
  languageSummaryText: {
    flex: 1, color: WarshPalette.parchment, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption, lineHeight: LineHeights.caption,
  },

  sectionHeader: {
    color: WarshPalette.goldText, fontFamily: Fonts.bold,
    fontSize: FontSizes.caption, textTransform: "uppercase", letterSpacing: 0.8,
    marginTop: Spacing.lg, marginBottom: Spacing.sm,
    marginLeft: 4,
  },

  card: {
    borderRadius: Radii.md, borderWidth: 0.5,
    borderColor: WarshPalette.parchmentCardBorder,
    backgroundColor: WarshPalette.white,
    overflow: "hidden",
  },
  divider: {
    height: 0.5, backgroundColor: WarshPalette.parchmentCardBorder,
    marginHorizontal: Spacing.md,
  },

  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.md,
    gap: Spacing.sm, minHeight: 52,
  },
  rowIcon: { width: 28, alignItems: "center" },
  rowLabel: { flex: 1 },
  rowText: {
    color: WarshPalette.ink, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyL, lineHeight: LineHeights.bodyL,
  },
  rowSub: {
    color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption, marginTop: 1,
  },
  sectionFootnote: {
    color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption, lineHeight: LineHeights.caption,
    marginTop: Spacing.sm, marginHorizontal: 4,
  },
  dangerText: { color: WarshPalette.wrongText },
  versionText: {
    color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
  },

  optionPills: {
    flexDirection: "row", gap: 6, flexWrap: "wrap",
    justifyContent: "flex-start",
  },
  optionPicker: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    minHeight: 52,
  },
  pill: {
    paddingHorizontal: Spacing.sm, paddingVertical: 4,
    borderRadius: Radii.full ?? 999, borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
    backgroundColor: WarshPalette.parchmentBg,
  },
  pillSelected: {
    borderColor: WarshPalette.sage,
    backgroundColor: WarshPalette.sage,
  },
  pillText: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.semiBold,
    fontSize: FontSizes.caption,
  },
  pillTextSelected: { color: WarshPalette.white },
  sheetScrim: { backgroundColor: WarshAlpha.sheetScrim },
  languageSheetBody: { gap: Spacing.md },
  languageSheet: {
    paddingHorizontal: Spacing.gutter, paddingTop: Spacing.sm,
    borderTopLeftRadius: Radii.xl, borderTopRightRadius: Radii.xl,
    backgroundColor: WarshPalette.parchmentBg,
  },
  sheetHandle: {
    alignSelf: "center", width: 42, height: 4, borderRadius: Radii.full,
    backgroundColor: WarshPalette.cream,
  },
  sheetHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginVertical: Spacing.sm,
  },
  sheetEyebrow: {
    color: WarshPalette.goldText, fontFamily: Fonts.semiBold,
    fontSize: FontSizes.label, textTransform: "uppercase", letterSpacing: 0.7,
  },
  sheetTitle: {
    marginTop: 2, color: WarshPalette.navy, fontFamily: Fonts.bold,
    fontSize: FontSizes.h1, lineHeight: LineHeights.h1,
  },
  languageChoice: {
    minHeight: 74, flexDirection: "row", alignItems: "center", gap: Spacing.md,
    padding: Spacing.md, borderRadius: Radii.md, borderWidth: 1,
    borderColor: WarshPalette.cream, backgroundColor: WarshPalette.white,
  },
  languageChoiceSelected: { borderColor: WarshPalette.navy, backgroundColor: WarshPalette.navy },
  choiceIcon: {
    width: 42, height: 42, alignItems: "center", justifyContent: "center",
    borderRadius: Radii.full, backgroundColor: WarshPalette.sageTintBg,
  },
  choiceIconSelected: { backgroundColor: WarshPalette.gold },
  choiceCopy: { flex: 1 },
  choiceTitle: { color: WarshPalette.ink, fontFamily: Fonts.semiBold, fontSize: FontSizes.bodyL },
  choiceTitleSelected: { color: WarshPalette.white },
  choiceBody: { color: WarshPalette.subtleBrown, fontFamily: Fonts.regular, fontSize: FontSizes.caption, marginTop: 2 },
  choiceBodySelected: { color: WarshAlpha.onNavyMuted },
});
