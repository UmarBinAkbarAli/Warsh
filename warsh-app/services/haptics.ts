import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform, Vibration } from "react-native";

const SETTINGS_PREFS_KEY = "warsh_settings";

/** Length of each vibration in ms. A wrong answer is softer than a right one. */
const PULSE_MS = { correct: 18, wrong: 9 } as const;

/** One short vibration, unless the learner switched "Haptics" off in Settings. */
export async function vibrateForAnswer(kind: keyof typeof PULSE_MS): Promise<void> {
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
