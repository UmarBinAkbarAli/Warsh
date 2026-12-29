import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, View, type StyleProp, type ViewStyle } from "react-native";

import { vibrateFor, type VibrationKind } from "@services/haptics";
import { during } from "../answer/answerMotion";

export type Span = readonly [start: number, end: number];

/** The easing curves used in the Figma timelines. */
export const ease = {
  in: Easing.bezier(0.42, 0, 1, 1),
  out: Easing.bezier(0, 0, 0.58, 1),
  inOut: Easing.bezier(0.42, 0, 0.58, 1),
  settle: Easing.bezier(0.45, 1.45, 0.8, 1),
};

/** How far `t` is through a span, eased, from 0 to 1. */
export function progress(t: number, [start, end]: Span, curve: (x: number) => number = ease.inOut) {
  const x = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return x === 0 || x === 1 ? x : curve(x);
}

type TimelineOptions = {
  from?: number;
  to: number;
  /** Waits on its first frame until this is true. */
  play?: boolean;
  /** Jump to the finished frame. */
  instant?: boolean;
  vibrate?: { at: number; kind: VibrationKind };
};

export type Timeline = {
  /** ms on the native driver, for everything that only moves or fades. */
  clock: Animated.Value;
  /** The same ms driven from JS, for SVG. Read it with `useTime`. */
  pen: Animated.Value;
  started: boolean;
};

/** Plays a span of a Figma timeline once. Reduced motion shows its last frame. */
export function useTimeline({ from = 0, to, play = true, instant = false, vibrate }: TimelineOptions): Timeline {
  const clock = useRef(new Animated.Value(from)).current;
  const pen = useRef(new Animated.Value(from)).current;
  const finished = useRef(false);
  const [started, setStarted] = useState(false);
  const vibration = useRef(vibrate).current;

  useEffect(() => {
    if (!play || finished.current) return;
    let active = true;
    let run: Animated.CompositeAnimation | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      finished.current = true;
      clock.setValue(to);
      pen.setValue(to);
    };

    if (instant) {
      finish();
      return;
    }

    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (!active) return;
        setStarted(true);
        if (reduceMotion) {
          finish();
          if (vibration) void vibrateFor(vibration.kind);
          return;
        }
        const timing = { toValue: to, duration: to - from, easing: Easing.linear };
        run = Animated.parallel([
          Animated.timing(clock, { ...timing, useNativeDriver: true }),
          Animated.timing(pen, { ...timing, useNativeDriver: false }),
        ]);
        run.start((result) => {
          if (result.finished) finished.current = true;
        });
        if (vibration) timer = setTimeout(() => void vibrateFor(vibration.kind), vibration.at - from);
      });

    return () => {
      active = false;
      clearTimeout(timer);
      run?.stop();
    };
  }, [clock, from, instant, pen, play, to, vibration]);

  return { clock, pen, started };
}

/** The current ms of a timeline, for drawing SVG frame by frame. */
export function useTime(pen: Animated.Value, from = 0) {
  const [t, setT] = useState(from);
  useEffect(() => {
    const id = pen.addListener(({ value }) => setT(value));
    return () => pen.removeListener(id);
  }, [pen]);
  return t;
}

type AppearProps = {
  clock: Animated.Value;
  span: Span;
  /** Distance it rises, in px. */
  rise?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Fades its content in, rising a little into place. */
export function Appear({ clock, span, rise = 0, children, style }: AppearProps) {
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: during(clock, span, 0, 1, ease.out),
          transform: [{ translateY: during(clock, span, rise, 0, ease.out) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Uncovers Arabic from right to left, the way it is written. */
export function RevealRtl({ clock, span, children, style }: Omit<AppearProps, "rise">) {
  const [width, setWidth] = useState(0);
  return (
    <View style={style} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {/* A window that slides open from the right while the words stay still. */}
      <Animated.View
        style={{
          overflow: "hidden",
          opacity: width > 0 ? 1 : 0,
          transform: [{ translateX: during(clock, span, width, 0, ease.inOut) }],
        }}
      >
        <Animated.View style={{ transform: [{ translateX: during(clock, span, -width, 0, ease.inOut) }] }}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}
