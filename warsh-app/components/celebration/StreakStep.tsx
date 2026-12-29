import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { StreakWeekRow } from "@components/StreakWeekRow";
import { useT } from "@i18n/index";
import { Fonts, WarshPalette, desktopFontSize, desktopLineHeight } from "../../constants/theme";
import { STREAK_ENDS, STREAK_VIBRATE, StreakCard } from "./StreakCard";
import { useTimeline } from "./timeline";

/** Shown once a day, after the first lesson: the ring closes and today is marked. */
export function StreakStep({ streak, instant }: { streak: number; instant: boolean }) {
  const t = useT();
  const [skipped, setSkipped] = useState(false);
  const timeline = useTimeline({ to: STREAK_ENDS, instant: instant || skipped, vibrate: STREAK_VIBRATE });

  return (
    <>
      <StreakCard
        streak={streak}
        label={t("player.completionStreak")}
        message={t("player.streakStepBody", { next: streak + 1 })}
        timeline={timeline}
        onSkip={() => setSkipped(true)}
      />
      <View style={styles.week}>
        <StreakWeekRow streak={streak} lastActiveDate={new Date()} showUpcoming clock={timeline.clock} />
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.key, styles.keyDone]} />
          <Text style={styles.legendText}>{t("player.streakLegendDone")}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.key, styles.keyUpcoming]} />
          <Text style={styles.legendText}>{t("player.streakLegendUpcoming")}</Text>
        </View>
      </View>
      {streak < 7 ? <Text style={styles.freezeHint}>{t("player.streakFreezeHint")}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  week: {
    marginTop: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 14,
    backgroundColor: WarshPalette.white,
  },
  legend: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginTop: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  key: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  keyDone: {
    backgroundColor: WarshPalette.navy,
  },
  keyUpcoming: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: WarshPalette.goldDeep,
  },
  legendText: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  freezeHint: {
    marginTop: 12,
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
    textAlign: "center",
  },
});
