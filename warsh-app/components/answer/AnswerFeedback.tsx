import { useState, type ReactNode } from "react";
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Ellipse, Path } from "react-native-svg";

import { WarshPalette } from "../../constants/theme";
import { CORRECT_TIMES, WRONG_TIMES, during, easeInOut, type AnswerMotion } from "./answerMotion";
import { PEN_LINE_HEIGHT, penLinePath } from "./answerShapes";

const timesFor = (motion: AnswerMotion) => (motion.result === "wrong" ? WRONG_TIMES : CORRECT_TIMES);

type RiseProps = {
  motion: AnswerMotion;
  part: "panel" | "panelBody" | "next";
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onHeight?: (height: number) => void;
};

const RISE = { panel: 28, panelBody: 0, next: 16 } as const;

/** Fades a part of the feedback in, rising a little into place. */
export function AnswerRise({ motion, part, children, style, onHeight }: RiseProps) {
  const span = timesFor(motion)[part];
  return (
    <Animated.View
      onLayout={onHeight ? (event) => onHeight(event.nativeEvent.layout.height) : undefined}
      style={[
        style,
        {
          opacity: during(motion.clock, span, 0, 1),
          transform: [{ translateY: during(motion.clock, span, RISE[part], 0) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const CONTOURS = Array.from({ length: 10 }, (_, i) => i + 1);
const CONTOUR_WIDTH = 230;
const CONTOUR_X = CONTOUR_WIDTH - 63;

/** Fine contour lines in the corner of the feedback card. */
export function AnswerContours({ correct }: { correct: boolean }) {
  return (
    <View pointerEvents="none" style={styles.contours}>
      <Svg width={CONTOUR_WIDTH} height="100%">
        {CONTOURS.map((i) => (
          <Ellipse
            key={i}
            cx={CONTOUR_X}
            cy={6}
            rx={i * 17}
            ry={i * 10}
            transform={`rotate(-14 ${CONTOUR_X} 6)`}
            fill="none"
            stroke={correct ? WarshPalette.defaultCardBorder : WarshPalette.wrongBorderSoft}
            strokeOpacity={0.5 - i * 0.042}
          />
        ))}
      </Svg>
    </View>
  );
}

const LINE_OVERHANG = 6;

type WordProps = {
  motion: AnswerMotion;
  /** Height of one line of the word; longer text gets no pen line. */
  lineHeight: number;
  enabled: boolean;
  children: ReactNode;
};

/** The Arabic being asked about, underlined from right to left once answered. */
export function AnsweredWord({ motion, lineHeight, enabled, children }: WordProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const width = size.width + LINE_OVERHANG * 2;
  const show = enabled && motion.result !== null && size.width > 0 && size.height < lineHeight * 1.5;
  const span = timesFor(motion).underline;

  return (
    <View
      style={styles.word}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      {children}
      {show ? (
        // A window that slides open from the right, while the line stays still.
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lineWindow,
            { top: size.height - 2, width, transform: [{ translateX: during(motion.clock, span, width, 0, easeInOut) }] },
          ]}
        >
          <Animated.View style={{ transform: [{ translateX: during(motion.clock, span, -width, 0, easeInOut) }] }}>
            <Svg width={width} height={PEN_LINE_HEIGHT}>
              <Path d={penLinePath(width)} fill={WarshPalette.gold} />
            </Svg>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One finished step of the progress bar; the newest one grows from the left. */
export function AnswerProgressFill({ motion, color }: { motion: AnswerMotion; color: string }) {
  return (
    <Animated.View
      style={[
        styles.progressFill,
        { backgroundColor: color, transform: [{ scaleX: during(motion.clock, timesFor(motion).progress, 0, 1, easeInOut) }] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  contours: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
  },
  word: {
    alignSelf: "center",
  },
  lineWindow: {
    position: "absolute",
    left: -LINE_OVERHANG,
    height: PEN_LINE_HEIGHT,
    overflow: "hidden",
  },
  progressFill: {
    flex: 1,
    transformOrigin: "left",
  },
});
