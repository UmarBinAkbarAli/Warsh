import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon } from "@components/Icon";

import { useT } from "@i18n/index";
import { getStreakWeek } from "@services/streakWeek";
import { FontSizes, Fonts, Spacing, WarshPalette } from "../constants/theme";
import { during } from "./answer/answerMotion";
import { TICK_HEIGHT, TICK_PATH, TICK_WIDTH } from "./answer/answerShapes";
import { ease } from "./celebration/timeline";

interface Props {
  streak: number;
  lastActiveDate: Date | string | null;
  /** Draw the days still to come as dashed rings, so they can't be read as missed days. */
  showUpcoming?: boolean;
  /** Streak animation clock: today fills in, then tomorrow pulses once. */
  clock?: Animated.Value;
}

/** Monday–Sunday row of the current streak. Shared by the lesson completion
 *  screen and Streak detail so both always show the same days. */
export function StreakWeekRow({ streak, lastActiveDate, showUpcoming = false, clock }: Props) {
  const t = useT();
  const { done, todayIndex } = getStreakWeek(streak, lastActiveDate);

  return (
    <View style={styles.row}>
      {done.map((isDone, index) => {
        const isToday = index === todayIndex;
        const isUpcoming = showUpcoming && index > todayIndex;
        const label = t(`streak.weekday.${index}`);
        return (
          <View
            key={index}
            style={styles.col}
            accessible
            accessibilityLabel={`${label}${isDone ? `, ${t("streak.dayDone")}` : ""}`}
          >
            {clock && isToday && isDone ? (
              <View style={[styles.circle, styles.circleToday]}>
                <Animated.View
                  style={[
                    styles.circle,
                    styles.circleDone,
                    styles.todayFill,
                    {
                      opacity: during(clock, [1140, 1150], 0, 1),
                      transform: [{ scale: during(clock, [1150, 1420], 0.2, 1, ease.settle) }],
                    },
                  ]}
                >
                  <ReedTick />
                </Animated.View>
              </View>
            ) : (
              <Animated.View
                style={[
                  styles.circle,
                  isDone ? styles.circleDone : null,
                  isToday && !isDone ? styles.circleToday : null,
                  isUpcoming ? styles.circleUpcoming : null,
                  clock && index === todayIndex + 1 ? { transform: [{ scale: pulse(clock) }] } : null,
                ]}
              >
                {isDone ? (
                  clock ? <ReedTick /> : <Icon name="checkmark" size={16} color={WarshPalette.parchment} />
                ) : isUpcoming ? null : <View style={styles.dot} />}
              </Animated.View>
            )}
            <Text style={[styles.label, isToday ? styles.labelToday : null]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function pulse(clock: Animated.Value) {
  return Animated.multiply(
    during(clock, [1500, 1680], 1, 1.12, ease.out),
    during(clock, [1680, 1950], 1, 1 / 1.12, ease.inOut)
  );
}

/** The reed-pen tick of the celebration screens. */
function ReedTick() {
  return (
    <Svg width={14} height={11.7} viewBox={`0 0 ${TICK_WIDTH} ${TICK_HEIGHT}`}>
      <Path d={TICK_PATH} fill={WarshPalette.parchment} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  col: {
    minWidth: 36,
    alignItems: "center",
    gap: Spacing.xs,
  },
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.parchmentSoft,
  },
  circleDone: {
    backgroundColor: WarshPalette.navy,
  },
  circleToday: {
    borderWidth: 2,
    borderColor: WarshPalette.gold,
  },
  // Covers the gold border of the circle it fills.
  todayFill: {
    position: "absolute",
    top: -2,
    left: -2,
  },
  circleUpcoming: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: WarshPalette.goldDeep,
    backgroundColor: "transparent",
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: WarshPalette.sageSoft,
  },
  label: {
    fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
    color: WarshPalette.subtleBrown,
  },
  labelToday: {
    fontFamily: Fonts.semiBold,
    color: WarshPalette.ink,
  },
});
