import { useRef, useState, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Radii, WarshPalette } from "../../constants/theme";
import {
  CORRECT_TIMES,
  OTHERS_OPACITY,
  WRONG_TIMES,
  during,
  settle,
  type AnswerMotion,
} from "./answerMotion";
import { TICK_HEIGHT, TICK_PATH, TICK_WIDTH, answerPath, type Box } from "./answerShapes";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type AnswerTone = "idle" | "correct" | "wrong";

type Props = {
  options: string[];
  chosen: string;
  isCorrect: (option: string) => boolean;
  motion: AnswerMotion;
  onAnswer: (option: string) => void;
  renderLabel: (option: string, tone: AnswerTone) => ReactNode;
};

const SEAL_SIZE = 24;
const SEAL_RIM = 2;
// Room for the pen path to bulge past the right-hand cards (the screen gutter).
const PATH_MARGIN = 24;

const measure = (view: View | null) =>
  new Promise<Box | null>((resolve) => {
    if (!view) resolve(null);
    else view.measure((_x, _y, width, height, x, y) => resolve({ x, y, width, height }));
  });

/** The grid of answers, with the ink, seal and pen path that follow a tap. */
export function AnswerOptions({ options, chosen, isCorrect, motion, onAnswer, renderLabel }: Props) {
  const { pen, result, settled } = motion;
  const gridRef = useRef<View>(null);
  const optionRefs = useRef<Record<string, View | null>>({});
  const [ends, setEnds] = useState<{ from: Box; to: Box; grid: Box } | null>(null);
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null);

  const path = result === "wrong" && !settled && ends ? answerPath(ends.from, ends.to) : null;

  // Measured at the tap, so the path fits whatever is on screen at that moment.
  async function findEnds(option: string) {
    const answer = options.find(isCorrect);
    if (!answer || answer === option) return;
    const [grid, from, to] = await Promise.all([
      measure(gridRef.current),
      measure(optionRefs.current[option]),
      measure(optionRefs.current[answer]),
    ]);
    if (!grid || !from || !to) return;
    const inGrid = (box: Box) => ({ ...box, x: box.x - grid.x, y: box.y - grid.y });
    setEnds({ grid, from: inGrid(from), to: inGrid(to) });
  }

  return (
    <View ref={gridRef} style={styles.grid}>
      {path && ends ? (
        <View pointerEvents="none" style={styles.path}>
          <Svg
            width={ends.grid.width + PATH_MARGIN * 2}
            height={ends.grid.height}
            viewBox={`${-PATH_MARGIN} 0 ${ends.grid.width + PATH_MARGIN * 2} ${ends.grid.height}`}
          >
            <AnimatedPath
              d={path.d}
              fill="none"
              stroke={WarshPalette.gold}
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeDasharray={[path.length, path.length * 3]}
              strokeDashoffset={pen.interpolate({
                inputRange: [0, 1, 2],
                outputRange: [path.length + 2, 0, -path.length - 2],
              })}
              strokeOpacity={pen.interpolate({ inputRange: [0, 0.02, 1.9, 2], outputRange: [0, 1, 1, 0] })}
            />
          </Svg>
        </View>
      ) : null}

      {options.map((option) => {
        const tone: AnswerTone = !result ? "idle" : isCorrect(option) ? "correct" : option === chosen ? "wrong" : "idle";
        return (
          <AnswerOption
            key={option}
            tone={tone}
            faded={result !== null && tone === "idle"}
            chosen={result !== null && option === chosen}
            touch={touch}
            motion={motion}
            viewRef={(view) => {
              optionRefs.current[option] = view;
            }}
            onPress={(point) => {
              setTouch(point);
              void findEnds(option);
              onAnswer(option);
            }}
            renderLabel={(labelTone) => renderLabel(option, labelTone)}
          />
        );
      })}
    </View>
  );
}

type OptionProps = {
  tone: AnswerTone;
  faded: boolean;
  chosen: boolean;
  touch: { x: number; y: number } | null;
  motion: AnswerMotion;
  viewRef: (view: View | null) => void;
  onPress: (point: { x: number; y: number } | null) => void;
  renderLabel: (tone: AnswerTone) => ReactNode;
};

function AnswerOption({ tone, faded, chosen, touch, motion, viewRef, onPress, renderLabel }: OptionProps) {
  const { clock, result, settled } = motion;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pressedAt = useRef<{ x: number; y: number } | null>(null);

  // The right answer waits for the pen path when the learner chose another one.
  const revealed = tone === "correct" && result === "wrong";
  const inkSpan = revealed ? WRONG_TIMES.answerInk : result === "wrong" ? WRONG_TIMES.ink : CORRECT_TIMES.ink;
  const labelSpan = revealed ? WRONG_TIMES.answerLabel : result === "wrong" ? WRONG_TIMES.label : CORRECT_TIMES.label;
  const borderSpan = revealed ? WRONG_TIMES.answerLabel : CORRECT_TIMES.border;
  const sealSpan = result === "wrong" ? WRONG_TIMES.seal : CORRECT_TIMES.seal;
  const othersSpan = result === "wrong" ? WRONG_TIMES.others : CORRECT_TIMES.others;

  const origin = revealed
    ? { x: size.width - 6, y: 4 }
    : touch ?? { x: size.width / 2, y: size.height / 2 };
  const inkRadius = Math.hypot(size.width, size.height);

  function rememberTouch(event: GestureResponderEvent) {
    const { locationX, locationY } = event.nativeEvent;
    pressedAt.current = Number.isFinite(locationX) && Number.isFinite(locationY) ? { x: locationX, y: locationY } : null;
  }

  return (
    <Pressable
      ref={viewRef}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: result !== null }}
      disabled={result !== null}
      onPressIn={rememberTouch}
      onPress={() => {
        const point = pressedAt.current;
        pressedAt.current = null;
        onPress(point);
      }}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      style={styles.option}
    >
      {({ pressed }) => (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.body,
            pressed ? styles.bodyPressed : null,
            faded ? { opacity: during(clock, othersSpan, 1, OTHERS_OPACITY) } : null,
          ]}
        >
          <View style={styles.face}>
            {tone !== "idle" ? (
              <Animated.View
                style={[
                  styles.ink,
                  {
                    backgroundColor: tone === "correct" ? WarshPalette.correctBg : WarshPalette.wrongBg,
                    width: inkRadius * 2,
                    height: inkRadius * 2,
                    borderRadius: inkRadius,
                    left: origin.x - inkRadius,
                    top: origin.y - inkRadius,
                    transform: [{ scale: during(clock, inkSpan, 0.001, 1) }],
                  },
                ]}
              />
            ) : null}
            {tone === "idle" ? (
              renderLabel("idle")
            ) : (
              <>
                <Animated.View style={settled ? null : { opacity: during(clock, labelSpan, 0, 1) }}>
                  {renderLabel(tone)}
                </Animated.View>
                {settled ? null : (
                  <Animated.View
                    aria-hidden
                    style={[styles.labelBefore, { opacity: during(clock, labelSpan, 1, 0) }]}
                  >
                    {renderLabel("idle")}
                  </Animated.View>
                )}
              </>
            )}
          </View>
          <View style={styles.border} />
          {tone !== "idle" ? (
            <Animated.View
              style={[
                styles.border,
                tone === "correct" ? styles.borderCorrect : styles.borderWrong,
                { opacity: during(clock, borderSpan, 0, 1) },
              ]}
            />
          ) : null}
          {tone === "correct" ? (
            <Animated.View
              style={[
                styles.seal,
                {
                  opacity: during(clock, [sealSpan[0], sealSpan[0] + 40], 0, 1),
                  transform: [{ scale: during(clock, sealSpan, 0.2, 1, settle) }],
                },
              ]}
            >
              <Svg width={TICK_WIDTH} height={TICK_HEIGHT} viewBox={`0 0 ${TICK_WIDTH} ${TICK_HEIGHT}`}>
                <Path d={TICK_PATH} fill={WarshPalette.white} />
              </Svg>
            </Animated.View>
          ) : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "center",
    justifyContent: "space-between",
    paddingTop: 32,
    paddingBottom: 120,
  },
  path: {
    position: "absolute",
    top: 0,
    left: -PATH_MARGIN,
  },
  option: {
    width: "48%",
    minHeight: 64,
    marginBottom: 12,
    borderRadius: Radii.sm,
    // Keeps the pen path hidden behind an answer that has faded back.
    backgroundColor: WarshPalette.creamBg,
  },
  body: {
    flexGrow: 1,
  },
  bodyPressed: {
    transform: [{ scale: 0.965 }],
  },
  face: {
    flexGrow: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: Radii.sm,
    padding: 13,
    backgroundColor: WarshPalette.white,
  },
  ink: {
    position: "absolute",
  },
  labelBefore: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: 13,
  },
  border: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.sm,
  },
  borderCorrect: {
    borderWidth: 2,
    borderColor: WarshPalette.sageDeep,
  },
  borderWrong: {
    borderColor: WarshPalette.wrongBorder,
  },
  seal: {
    position: "absolute",
    top: 4 - SEAL_SIZE / 2 - SEAL_RIM,
    right: 6 - SEAL_SIZE / 2 - SEAL_RIM,
    width: SEAL_SIZE + SEAL_RIM * 2,
    height: SEAL_SIZE + SEAL_RIM * 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: SEAL_RIM,
    borderColor: WarshPalette.creamBg,
    borderRadius: SEAL_SIZE / 2 + SEAL_RIM,
    backgroundColor: WarshPalette.sageDeep,
  },
});
