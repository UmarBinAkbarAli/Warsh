import Constants from "expo-constants";
import * as Device from "expo-device";
import { AppState, Platform } from "react-native";
import { WarshPalette } from "../constants/theme";
import { translate } from "../i18n";
import { useAuthStore } from "../stores/authStore";
import type { AppLanguage } from "./language";
import { track } from "./analytics";

type NotificationsModule = typeof import("expo-notifications");

let notificationsModule: NotificationsModule | null | undefined;
let handlerConfigured = false;

function isExpoGo() {
  return Constants.appOwnership === "expo";
}

async function getNotifications() {
  // Push notifications are a native-only feature for Warsh. Skip entirely on
  // web so the browser learning experience never touches unsupported APIs.
  if (Platform.OS === "web") {
    return null;
  }
  if (isExpoGo()) {
    return null;
  }

  if (notificationsModule !== undefined) {
    return notificationsModule;
  }

  try {
    notificationsModule = await import("expo-notifications");
  } catch {
    notificationsModule = null;
  }

  if (notificationsModule && !handlerConfigured) {
    notificationsModule.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  }

  return notificationsModule;
}

const IDS = {
  // Before 1.0.22 the daily reminder was one repeating alarm under this id.
  legacyDailyReminder: "warsh-daily-reminder",
  dailyReminderPrefix: "warsh-daily-reminder-",
  riskPrefix: "warsh-streak-risk-",
  // Before the word was named in the reminder, it was one repeating alarm.
  legacyWordOfDay: "warsh-word-of-day",
  wordOfDayPrefix: "warsh-word-of-day-",
};

// Same id the app has always used, so devices that already have the channel
// get it renamed in place instead of a second entry in Android settings.
const REMINDER_CHANNEL_ID = "default";

// Notifications are scheduled outside React, so read the interface language
// straight from the store rather than through `useLanguage()`.
function currentLanguage(): AppLanguage {
  return useAuthStore.getState().user?.nativeLanguage === "ur" ? "ur" : "en";
}

function t(key: string, params?: Record<string, string | number>) {
  return translate(currentLanguage(), key, params);
}

// Android drops any notification without a channel into a system channel it
// labels "Miscellaneous" in settings. Create ours on every scheduling path,
// not only when asking for permission, so it exists even when permission was
// granted earlier (reinstall, or granted at first launch).
async function ensureReminderChannel(Notifications: NotificationsModule) {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: t("notifications.channelName"),
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250],
    lightColor: WarshPalette.gold,
  }).catch(() => {});
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!Device.isDevice) return false;

  const Notifications = await getNotifications();
  if (!Notifications) return false;

  // On Android 13+ expo-notifications reports "denied" for a permission that
  // was never asked (notifications stay off until POST_NOTIFICATIONS is
  // granted), so "denied" alone must not stop us. `canAskAgain` is false only
  // once the learner has refused for good (or on Android 12 and older, where
  // there is no runtime prompt and they switched notifications off).
  const { status: existing, canAskAgain } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  if (!canAskAgain) return false;

  await ensureReminderChannel(Notifications);

  const { status } = await Notifications.requestPermissionsAsync();
  track("notification_permission_result", { status });
  return status === "granted";
}

export async function getNotificationPermissionStatus(): Promise<"granted" | "denied" | "undetermined"> {
  if (!Device.isDevice) return "denied";

  const Notifications = await getNotifications();
  if (!Notifications) return "denied";

  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

// The Android app draws the picture itself when the notification appears (see
// NotificationPicture.kt); `action` is the button under it.
const PICTURE_CATEGORY = "warsh-picture";

type Reminder = {
  title: string;
  body: string;
  data: { screen: string; wordId?: string; action?: string; picture?: Record<string, unknown> };
};

function toContent({ title, body, data }: Reminder) {
  return { title, body, data, sound: false as const, ...(data.picture ? { categoryIdentifier: PICTURE_CATEGORY } : null) };
}

async function scheduleDailyAt(
  identifier: string,
  hour: number,
  minute: number,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, data: data ?? {}, sound: false },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: REMINDER_CHANNEL_ID,
    },
  });
}

// Device-local calendar date, so "today" matches the learner's own evening.
function localDateTag(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Study days start at 04:00 PKT, which is 23:00 UTC.
function studyDay(date: Date) {
  return Math.floor((date.getTime() + 3600000) / 86400000);
}

const DAILY_REMINDER_DAYS = 7;

async function cancelDailyReminders(Notifications: NotificationsModule) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  await Promise.all([
    Notifications.cancelScheduledNotificationAsync(IDS.legacyDailyReminder).catch(() => {}),
    ...scheduled
      .filter((item) => item.identifier.startsWith(IDS.dailyReminderPrefix) || item.identifier.startsWith(IDS.riskPrefix))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {})),
  ]);
}

// One reminder per evening for the next week, as separate one-off alarms.
// A single repeating alarm cannot skip just today, so meeting the daily goal
// used to cancel it outright, and it only came back when the learner opened
// the app again — the very learner the reminder exists for. One-off alarms let
// today be skipped while tomorrow's stays, and stop after a week of silence
// instead of nagging forever. Every app open and finished lesson renews them.
async function scheduleDailyReminders(
  Notifications: NotificationsModule,
  reminder: Reminder,
  skipToday: boolean,
  daily: boolean,
  risk?: Reminder
) {
  await cancelDailyReminders(Notifications);
  const now = new Date();
  const today = studyDay(now);
  for (let offset = 0; offset < DAILY_REMINDER_DAYS; offset++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 20, 0, 0);
    // Never carry today's streak count into a later study day.
    const sameDay = today === studyDay(at);
    const warning = sameDay ? risk : undefined;
    if (at <= now || (skipToday && sameDay) || (!daily && !warning)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `${IDS.dailyReminderPrefix}${localDateTag(at)}`,
      content: toContent(warning ?? reminder),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: REMINDER_CHANNEL_ID },
    });
  }
}

// From GET /api/notifications/plan.
export interface ReminderPlan {
  /** A word from the learner's next lesson, or null when it teaches no single word. */
  lessonWord: { arabic: string; reference: string | null; inEveryPrayer: boolean } | null;
  words: { dayIndex: number; id: string; arabic: string; count: number | null }[];
}

/** One true line about a word that tonight's lesson really teaches. */
function dailyReminder(userName: string, word: ReminderPlan["lessonWord"] | undefined): Reminder {
  if (!word) {
    return {
      title: t("notifications.dailyTitle", { name: userName.trim() || t("notifications.friend") }),
      body: t("notifications.dailyBody"),
      data: { screen: "learn" },
    };
  }
  const title = word.inEveryPrayer
    ? t("notifications.lessonWordPrayer")
    : word.reference
      ? t("notifications.lessonWordAyah", { reference: word.reference })
      : t("notifications.lessonWordNew");
  return {
    title,
    body: t("notifications.lessonWordBody"),
    data: {
      screen: "learn",
      action: t("notifications.actionLesson"),
      picture: { kind: "lesson", arabic: word.arabic, reference: word.reference ?? "", means: t("notifications.itMeans") },
    },
  };
}

// The finish line is only news when it is close; other evenings keep the streak.
const GOAL_IN_SIGHT_DAYS = 3;

function streakReminder(streak: number, goal: number | null | undefined): Reminder {
  const left = goal ? goal - streak : 0;
  const action = t("notifications.actionLesson");
  const tonight = t("notifications.tonight");
  if (goal && left > 0 && left <= GOAL_IN_SIGHT_DAYS) {
    const last = left === 1;
    return {
      title: last ? t("notifications.goalTitleLast", { goal }) : t("notifications.goalTitle", { left, goal }),
      body: last ? t("notifications.goalBodyLast") : t("notifications.goalBody", { next: left - 1 }),
      data: {
        screen: "learn",
        action,
        picture: { kind: "goal", days: streak, goal, unit: t("notifications.ofDays", { goal }), tonight },
      },
    };
  }
  return {
    title: t("notifications.streakTitle", { next: streak + 1 }),
    body: t("notifications.streakBody"),
    data: {
      screen: "learn",
      action,
      picture: {
        kind: "streak",
        days: streak,
        unit: t("notifications.days"),
        headline: t("notifications.closeTheCircle"),
        tonight,
      },
    },
  };
}

// Below this a count says little, so the reminder does not use it.
const MIN_WORD_COUNT = 10;

/** The coming mornings that the plan has a word for; none once it has run out. */
function wordMornings(words: ReminderPlan["words"]) {
  const now = new Date();
  return words.flatMap((_, offset) => {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 9, 0, 0);
    // The server changes the word at midnight UTC.
    const word = words.find(({ dayIndex }) => dayIndex === Math.floor(at.getTime() / 86400000));
    return word && at > now ? [{ at, word }] : [];
  });
}

// One alarm per morning, because each day has its own word. Without a usable
// plan the alarms already set are kept; a device that has none gets a general one.
async function scheduleWordReminders(Notifications: NotificationsModule, enabled: boolean, words: ReminderPlan["words"] | undefined) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  const named = scheduled.filter((item) => item.identifier.startsWith(IDS.wordOfDayPrefix));
  const mornings = wordMornings(words ?? []);
  if (enabled && mornings.length === 0) {
    if (named.length === 0) {
      await scheduleDailyAt(IDS.legacyWordOfDay, 9, 0, t("notifications.wordTitle"), t("notifications.wordBody"), { screen: "vocabulary" });
    }
    return;
  }

  await Promise.all(
    [IDS.legacyWordOfDay, ...named.map((item) => item.identifier)].map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
    )
  );
  if (!enabled) return;

  for (const { at, word } of mornings) {
    const count = word.count ?? 0;
    await Notifications.scheduleNotificationAsync({
      identifier: `${IDS.wordOfDayPrefix}${localDateTag(at)}`,
      content: toContent({
        title: count >= MIN_WORD_COUNT ? t("notifications.wordCountTitle", { count }) : t("notifications.wordQuranTitle"),
        body: t("notifications.wordMeaningBody"),
        data: {
          screen: "vocabulary",
          wordId: word.id,
          action: t("notifications.actionMeaning"),
          picture: {
            kind: "word",
            arabic: word.arabic,
            count: count >= MIN_WORD_COUNT ? count : 0,
            label: t("notifications.wordOfTheDay"),
            means: t("notifications.itMeans"),
          },
        },
      }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: REMINDER_CHANNEL_ID },
    });
  }
}

export interface NotificationPrefs {
  dailyReminderEnabled: boolean;
  streakRiskEnabled: boolean;
  milestoneEnabled: boolean;
  wordOfDayEnabled?: boolean;
}

export async function setupNotificationSchedules(
  prefs: NotificationPrefs,
  userName: string,
  currentStreak: number,
  streakGoalDays?: number | null,
  // True once today's daily goal is met: no reminder tonight.
  skipToday = false,
  plan?: ReminderPlan | null
): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  const permitted = await getNotificationPermissionStatus();
  if (permitted !== "granted") return;

  await ensureReminderChannel(Notifications);

  const risk =
    !skipToday && prefs.streakRiskEnabled && currentStreak >= 3 ? streakReminder(currentStreak, streakGoalDays) : undefined;
  await scheduleDailyReminders(
    Notifications,
    dailyReminder(userName, plan?.lessonWord),
    skipToday,
    prefs.dailyReminderEnabled,
    risk
  );
  await scheduleWordReminders(Notifications, prefs.wordOfDayEnabled ?? prefs.dailyReminderEnabled, plan?.words);
}

const SETTINGS_PREFS_KEY = "warsh_settings";

// Schedule reminders from the learner's saved preferences and current streak.
// With `ask`, show the system permission prompt when it can still be shown;
// without it, schedule only if permission was already granted. The prompt is
// asked after the learner's first finished lesson, never on app entry, because
// Android allows it to be shown at most twice. It is shown automatically only
// once per device; after a "no", the Settings switches can still ask.
const REMINDER_PROMPTED_KEY = "warsh_reminder_prompted_v1";

// Serialize changes to the OS alarms. Only scheduling runs in this queue, never
// a network request, so logout cannot be held up by a slow backend.
let pending = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  const next = pending.then(task);
  pending = next.catch(() => {});
  return next;
}

// Logout advances the session, which drops any refresh still in flight. Among
// refreshes, one that started earlier never overwrites a later one.
let session = 0;
let lastStarted = 0;
let lastApplied = 0;

// Last known progress, so a refresh without a connection rebuilds the same
// reminders instead of dropping tonight's.
const REMINDER_PROGRESS_KEY = "warsh_reminder_progress_v1";
const REMINDER_PLAN_KEY = "warsh_reminder_plan_v1";

interface ReminderProgress {
  day: number;
  streak: number;
  streakGoalDays: number | null;
  dailyGoalMet: boolean;
}

// What the saved progress still tells us today. A streak carries over only from
// today, or from yesterday when that day's goal was met.
function savedProgressToday(raw: string | null, today: number): ReminderProgress {
  const saved: ReminderProgress | null = raw ? JSON.parse(raw) : null;
  const sameDay = saved?.day === today;
  const streakHolds = sameDay || (saved?.day === today - 1 && saved.dailyGoalMet);
  return {
    day: today,
    streak: saved && streakHolds ? saved.streak : 0,
    streakGoalDays: saved?.streakGoalDays ?? null,
    dailyGoalMet: Boolean(saved && sameDay && saved.dailyGoalMet),
  };
}

// `goalMet`: the caller already knows today's goal is met (a lesson was just
// completed), so tonight stays quiet even if the progress request fails.
export async function enableReminders({ ask, goalMet = false }: { ask: boolean; goalMet?: boolean }): Promise<void> {
  const startedSession = session;
  const order = ++lastStarted;
  const user = useAuthStore.getState().user;

  const [{ default: AsyncStorage }, { default: api }] = await Promise.all([
    import("@react-native-async-storage/async-storage"),
    import("./api"),
  ]);
  let granted = (await getNotificationPermissionStatus()) === "granted";
  if (!granted && ask && !(await AsyncStorage.getItem(REMINDER_PROMPTED_KEY))) {
    await AsyncStorage.setItem(REMINDER_PROMPTED_KEY, "1");
    granted = await requestNotificationPermission();
  }
  if (!granted) return;

  const [progressRes, planRes] = await Promise.all([
    api.get("/api/progress").catch(() => null),
    api.get("/api/notifications/plan").catch(() => null),
  ]);

  return enqueue(async () => {
    if (startedSession !== session || order < lastApplied) return;
    lastApplied = order;

    const progressKey = `${REMINDER_PROGRESS_KEY}_${user?.id ?? ""}`;
    const today = studyDay(new Date());
    const fresh = progressRes?.data.data;
    const progress: ReminderProgress = fresh
      ? {
          day: today,
          streak: fresh.streak ?? 0,
          streakGoalDays: fresh.streakGoalDays ?? null,
          dailyGoalMet: fresh.dailyGoalMet === true,
        }
      : savedProgressToday(await AsyncStorage.getItem(progressKey).catch(() => null), today);
    if (goalMet) progress.dailyGoalMet = true;
    if (fresh || goalMet) {
      await AsyncStorage.setItem(progressKey, JSON.stringify(progress)).catch(() => {});
    }

    // Offline, the last plan still holds, unless its lesson was just finished.
    const planKey = `${REMINDER_PLAN_KEY}_${user?.id ?? ""}`;
    let plan: ReminderPlan | null = planRes?.data.data ?? null;
    if (plan) {
      await AsyncStorage.setItem(planKey, JSON.stringify(plan)).catch(() => {});
    } else if (goalMet) {
      await AsyncStorage.removeItem(planKey).catch(() => {});
    } else {
      const saved = await AsyncStorage.getItem(planKey).catch(() => null);
      plan = saved ? JSON.parse(saved) : null;
    }

    // Read preferences here, not before the request, so a switch changed while
    // it was in flight is respected.
    const rawPrefs = await AsyncStorage.getItem(SETTINGS_PREFS_KEY);
    const prefs = rawPrefs ? JSON.parse(rawPrefs) : {};
    await setupNotificationSchedules(
      {
        dailyReminderEnabled: prefs.dailyReminderEnabled !== false,
        streakRiskEnabled: prefs.streakRiskEnabled !== false,
        milestoneEnabled: prefs.milestoneEnabled !== false,
        wordOfDayEnabled: prefs.wordOfDayEnabled ?? prefs.dailyReminderEnabled !== false,
      },
      fresh?.userName ?? user?.name ?? "",
      progress.streak,
      progress.streakGoalDays,
      progress.dailyGoalMet,
      plan
    );
  });
}

// App entry: keep existing reminders current, and ask learners who already
// finished a lesson before this prompt moved (they were never asked).
export async function initReminders(): Promise<void> {
  if ((await getNotificationPermissionStatus()) === "granted") {
    await enableReminders({ ask: false });
    return;
  }
  const [{ default: AsyncStorage }, { default: api }] = await Promise.all([
    import("@react-native-async-storage/async-storage"),
    import("./api"),
  ]);
  if (await AsyncStorage.getItem(REMINDER_PROMPTED_KEY)) return;
  const progress = (await api.get("/api/progress")).data.data;
  if (Array.isArray(progress.completedLessons) && progress.completedLessons.length > 0) {
    await enableReminders({ ask: true });
  }
}

export interface EarnedMilestone {
  key: string;
  /** Its Arabic name. */
  title: string;
  xpReward: number;
  /** Drawing of its icon, on a 24 grid. */
  icon?: readonly string[];
}

// Milestones earned but not shown yet. The milestone screen tells the learner
// itself, so a notification is sent only if they leave the app before it.
let unseenMilestones: EarnedMilestone[] = [];
let watchingForLeave = false;

export function announceMilestonesOnLeave(milestones: EarnedMilestone[]) {
  if (Platform.OS === "web") return;
  unseenMilestones = milestones;
  if (watchingForLeave) return;
  watchingForLeave = true;
  AppState.addEventListener("change", (state) => {
    if (state !== "background") return;
    const leaving = unseenMilestones;
    unseenMilestones = [];
    for (const milestone of leaving) fireMilestoneNotification(milestone).catch(() => {});
  });
}

export function markMilestonesSeen() {
  unseenMilestones = [];
}

export async function fireMilestoneNotification({ key, title, xpReward, icon }: EarnedMilestone): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  const permitted = await getNotificationPermissionStatus();
  if (permitted !== "granted") return;

  await ensureReminderChannel(Notifications);
  const { default: storage } = await import("@react-native-async-storage/async-storage");
  const raw = await storage.getItem(SETTINGS_PREFS_KEY);
  if (raw && JSON.parse(raw).milestoneEnabled === false) return;
  // What was achieved in plain words; a milestone this version does not know
  // yet falls back to its Arabic name.
  const meaningKey = `milestones.meaning.${key}`;
  const meaning = t(meaningKey);
  await Notifications.scheduleNotificationAsync({
    content: toContent({
      title: meaning === meaningKey ? title : meaning,
      body: t("notifications.milestoneBody"),
      data: {
        screen: "milestones",
        action: t("notifications.actionMilestone"),
        picture: { kind: "milestone", arabic: title, points: t("milestones.points", { count: xpReward }), icon: icon ?? [] },
      },
    }),
    // On Android a bare `null` trigger also lands in "Miscellaneous";
    // a channel-only trigger still fires immediately.
    trigger: Platform.OS === "android" ? { channelId: REMINDER_CHANNEL_ID } : null,
  });
}

export function cancelAllNotifications() {
  session++;
  unseenMilestones = [];
  return enqueue(cancelSchedules);
}

async function cancelSchedules(): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function clearNotificationBadge(): Promise<void> {
  const Notifications = await getNotifications();
  if (!Notifications) return;

  await Notifications.setBadgeCountAsync(0).catch(() => {});
}

export async function addNotificationResponseListener(
  onScreen: (screen: string | undefined, wordId: string | undefined) => void
): Promise<{ remove: () => void } | null> {
  const Notifications = await getNotifications();
  if (!Notifications) return null;

  return Notifications.addNotificationResponseReceivedListener((response) => {
    const { screen, wordId } = response.notification.request.content.data ?? {};
    onScreen(typeof screen === "string" ? screen : undefined, typeof wordId === "string" ? wordId : undefined);
  });
}
