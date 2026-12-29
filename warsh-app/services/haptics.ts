import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform, Vibration } from "react-native";

const SETTINGS_PREFS_KEY = "warsh_settings";

/** Length of each vibration in ms. A wrong answer is softer than a right one. */
const PULSE_MS = { correct: 18, wrong: 9, lessonComplete: 18, streak: 18, milestone: 32 } as const;

export type VibrationKind = keyof typeof PULSE_MS;

/** One short vibration, unless the learner switched "Haptics" off in Settings. */
export async function vibrateFor(kind: VibrationKind): Promise<void> {
  // iOS ignores the length and always gives a long buzz; web has no setting.
  if (Platform.OS !== "android") return;
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_PREFS_KEY);
    if (raw && JSON.parse(raw).hapticsEnabled === false) return;
    Vibration.vibrate(PULSE_MS[kind]);
  } catch {
    // Feedback only: never let it interrupt a lesson.
  }
}
