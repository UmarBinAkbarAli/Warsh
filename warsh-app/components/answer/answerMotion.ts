import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

import { vibrateForAnswer } from "@services/haptics";

// Timings in ms, from the approved Figma sections "Correct answer · the word
// answers back" (118:4104) and "Wrong answer · the pen shows the way" (122:4140).
type Span = readonly [start: number, end: number];

export const CORRECT_TIMES = {
  ink: [30, 320],
  label: [100, 220],
  border: [30, 200],
  others: [100, 350],
  seal: [200, 420],
  underline: [260, 620],
  progress: [300, 700],
  panel: [300, 620],
  panelBody: [450, 800],
  next: [450, 750],
} as const satisfies Record<string, Span>;

export const WRONG_TIMES = {
  ink: [30, 340],
  label: [100, 240],
  border: [30, 200],
  others: [300, 550],
  path: [250, 540],
  pathLeaves: [640, 920],
  answerInk: [520, 840],
  answerLabel: [560, 700],
  seal: [500, 740],
  underline: [720, 1020],
  progress: [600, 1000],
  panel: [660, 960],
  panelBody: [860, 1100],
  next: [780, 1060],
} as const satisfies Record<string, Span>;

export const OTHERS_OPACITY = 0.55;

const TOTAL_MS = 1100;
const SAMPLES = 12;

export const easeOut = Easing.out(Easing.cubic);
export const easeInOut = Easing.inOut(Easing.cubic);
export const settle = Easing.out(Easing.back(1.7));

/**
 * Animate from one value to another between two moments of the shared clock.
 * The native driver cannot run easing inside an interpolation, so the curve is
 * sampled into short straight pieces.
 */
export function during(
  clock: Animated.Value,
  [start, end]: Span,
  from: number,
  to: number,
  ease: (x: number) => number = easeOut,
) {
  const steps = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES);
  return clock.interpolate({
    inputRange: steps.map((x) => start + (end - start) * x),
    outputRange: steps.map((x) => from + (to - from) * ease(x)),
    extrapolate: "clamp",
  });
}

export type AnswerMotion = {
  /** ms since the answer was given; drives everything that only moves or fades. */
  clock: Animated.Value;
  /** 0 → 1 draws the pen path, 1 → 2 lifts it from its tail. JS driven, for SVG. */
  pen: Animated.Value;
  /** null until the learner answers. */
  result: "correct" | "wrong" | null;
  /** True once nothing is moving, so helper layers can be removed. */
  settled: boolean;
};

/** One clock for everything that reacts to an answer. Resets when `result` is null. */
export function useAnswerMotion(result: AnswerMotion["result"]): AnswerMotion {
  const clock = useRef(new Animated.Value(0)).current;
  const pen = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const [settledResult, setSettledResult] = useState<AnswerMotion["result"]>(null);

  useEffect(() => {
    let active = true;
    const update = (value: boolean) => {
      if (active) reduceMotion.current = value;
    };
    AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const finish = useCallback(() => {
    clock.setValue(TOTAL_MS);
    pen.setValue(2);
    setSettledResult(result);
  }, [clock, pen, result]);

  useLayoutEffect(() => {
    if (!result) {
      clock.setValue(0);
      pen.setValue(0);
      setSettledResult(null);
      return;
    }
    void vibrateForAnswer(result);
    if (reduceMotion.current) {
      finish();
      return;
    }

    const run = Animated.timing(clock, {
      toValue: TOTAL_MS,
      duration: TOTAL_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    const [drawAt, drawnAt] = WRONG_TIMES.path;
    const [leaveAt, goneAt] = WRONG_TIMES.pathLeaves;
    const line = Animated.sequence([
      Animated.delay(drawAt),
      Animated.timing(pen, { toValue: 1, duration: drawnAt - drawAt, easing: easeInOut, useNativeDriver: false }),
      Animated.delay(leaveAt - drawnAt),
      Animated.timing(pen, { toValue: 2, duration: goneAt - leaveAt, easing: easeInOut, useNativeDriver: false }),
    ]);
    run.start(({ finished }) => {
      if (finished) setSettledResult(result);
    });
    if (result === "wrong") line.start();
    return () => {
      run.stop();
      line.stop();
    };
  }, [clock, finish, pen, result]);

  return { clock, pen, result, settled: result !== null && settledResult === result };
}
