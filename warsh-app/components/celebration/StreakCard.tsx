import { useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { Icon } from "@components/Icon";
import { Fonts, Radii, WarshPalette, desktopFontSize, desktopLineHeight } from "../../constants/theme";
import { during } from "../answer/answerMotion";
import { SceneColors } from "./celebrationArt";
import { Appear, ease, progress, useTime, type Timeline } from "./timeline";

// Moments in ms, from the approved Figma timeline (125:4177).
export const STREAK_ENDS = 1950;
export const STREAK_VIBRATE = { at: 550, kind: "streak" } as const;

const MAX_MARKS = 30;
const RADIUS = 112;
const BOX = 260;
const MIDDLE = BOX / 2;
const SWEEPS = [
  { size: 300, opacity: 0.15 },
  { size: 380, opacity: 0.126 },
  { size: 464, opacity: 0.101 },
  { size: 552, opacity: 0.074 },
  { size: 644, opacity: 0.047 },
];

type Props = { streak: number; label: string; message: string; timeline: Timeline; onSkip: () => void };

/** The learner's days as a ring: tonight drops into the gap and closes it. */
export function StreakCard({ streak, label, message, timeline, onSkip }: Props) {
  const { clock, pen } = timeline;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ringTop, setRingTop] = useState(0);
  const numberSize = streak >= 1000 ? styles.numberLong : null;

  return (
    <Pressable
      accessible={false}
      onPress={onSkip}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      style={styles.card}
    >
      {size.width > 0 ? <Backdrop {...size} middle={ringTop + MIDDLE} clock={clock} /> : null}

      <View style={styles.ring} onLayout={({ nativeEvent }) => setRingTop(nativeEvent.layout.y)}>
        {SWEEPS.map(({ size: width, opacity }) => (
          <View
            key={width}
            pointerEvents="none"
            style={[
              styles.sweep,
              { width, height: width, borderRadius: width / 2, top: (BOX - width) / 2, left: (BOX - width) / 2, opacity },
            ]}
          />
        ))}
        <Ring pen={pen} days={Math.min(MAX_MARKS, Math.max(1, streak))} />
        <Animated.View
          style={[
            styles.tonight,
            {
              opacity: during(clock, [300, 400], 0, 1, ease.out),
              transform: [{ translateY: during(clock, [300, 550], -52, 0, ease.in) }, { rotate: "45deg" }],
            },
          ]}
        />
        <View style={styles.centre}>
          <Icon name="flame-outline" size={24} color={WarshPalette.parchment} />
          <View>
            <Animated.View
              aria-hidden
              style={[
                styles.numberBefore,
                {
                  opacity: during(clock, [700, 860], 1, 0, ease.in),
                  transform: [{ translateY: during(clock, [700, 880], 0, -22, ease.in) }],
                },
              ]}
            >
              <Text style={[styles.number, numberSize]}>{Math.max(0, streak - 1)}</Text>
            </Animated.View>
            <Animated.Text
              style={[
                styles.number,
                numberSize,
                {
                  opacity: during(clock, [820, 1040], 0, 1, ease.out),
                  transform: [{ translateY: during(clock, [820, 1120], 24, 0, ease.out) }],
                },
              ]}
            >
              {streak}
            </Animated.Text>
          </View>
          <Text style={styles.label} accessibilityRole="header">{label}</Text>
        </View>
      </View>

      <Appear clock={clock} span={[1000, 1300]} rise={10} style={styles.messageRow}>
        <Text style={styles.message}>{message}</Text>
      </Appear>
    </Pressable>
  );
}

type BackdropProps = { width: number; height: number; middle: number; clock: Animated.Value };

function Backdrop({ width, height, middle, clock }: BackdropProps) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="streak-copper" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={height}>
            <Stop offset="0" stopColor={SceneColors.copper} />
            <Stop offset="0.55" stopColor={SceneColors.copperMid} />
            <Stop offset="1" stopColor={SceneColors.copperDeep} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#streak-copper)" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: during(clock, [550, 1050], 0.35, 1, ease.out) }]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="streak-light" gradientUnits="userSpaceOnUse" cx={width / 2} cy={middle} r={250} fx={width / 2} fy={middle}>
              <Stop offset="0" stopColor={WarshPalette.parchment} stopOpacity={0.85} />
              <Stop offset="0.45" stopColor={WarshPalette.wrongBorder} stopOpacity={0.4} />
              <Stop offset="1" stopColor={WarshPalette.wrongBorder} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#streak-light)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** A point on the ring; 0° is the top, clockwise. */
function at(degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  return { x: MIDDLE + RADIUS * Math.sin(angle), y: MIDDLE - RADIUS * Math.cos(angle) };
}

/** An arc in two halves, so that a whole circle can be drawn too. */
function arc(from: number, to: number) {
  const points = [from, (from + to) / 2, to].map(at);
  const sweep = to > from ? 1 : 0;
  const turn = `A${RADIUS} ${RADIUS} 0 0 ${sweep}`;
  return `M${points[0].x} ${points[0].y}${turn} ${points[1].x} ${points[1].y}${turn} ${points[2].x} ${points[2].y}`;
}

const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GLINT = arc(0, -360);

/** When the glint passes a mark, given how far round the ring the mark is. */
function passingTime(fraction: number) {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (ease.inOut(middle) < fraction) low = middle;
    else high = middle;
  }
  return 690 + 520 * low;
}

function Ring({ pen, days }: { pen: Animated.Value; days: number }) {
  const t = useTime(pen);
  const [marks] = useState(() =>
    Array.from({ length: days - 1 }, (_, i) => ({
      ...at(((i + 1) * 360) / days),
      passes: passingTime(1 - (i + 1) / days),
    }))
  );
  const half = 180 / days;
  const gap = CIRCUMFERENCE / days;
  const closed = progress(t, [550, 760], ease.out);
  const glintFrom = progress(t, [800, 1340]) * CIRCUMFERENCE;
  const glintTo = progress(t, [720, 1240]) * CIRCUMFERENCE;
  const line = { fill: "none", stroke: WarshPalette.highlightBgSoft, strokeOpacity: 0.95, strokeWidth: 2, strokeLinecap: "round" as const };

  return (
    <Svg width={BOX} height={BOX} style={styles.art}>
      <Defs>
        <LinearGradient id="streak-centre" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SceneColors.copperDeep} />
          <Stop offset="1" stopColor={SceneColors.copperInk} />
        </LinearGradient>
      </Defs>
      <Circle cx={MIDDLE} cy={MIDDLE} r={87.5} fill="url(#streak-centre)" stroke={WarshPalette.parchment} strokeOpacity={0.5} />
      {days > 1 ? <Path d={arc(half, 360 - half)} {...line} /> : null}
      {closed > 0 ? (
        <Path d={arc(half, -half)} {...line} strokeDasharray={[gap, gap * 2]} strokeDashoffset={gap * (1 - closed)} />
      ) : null}
      {marks.map(({ x, y, passes }) => {
        const swell =
          t < passes + 100 ? progress(t, [passes, passes + 100], ease.out) : 1 - progress(t, [passes + 100, passes + 300]);
        return <Circle key={`${x}-${y}`} cx={x} cy={y} r={5 * (1 + 0.55 * swell)} fill={WarshPalette.highlightBgSoft} />;
      })}
      {glintTo > glintFrom ? (
        <Path
          d={GLINT}
          fill="none"
          stroke={WarshPalette.white}
          strokeWidth={4}
          strokeLinecap="round"
          strokeOpacity={1 - progress(t, [1220, 1340], ease.out)}
          strokeDasharray={[glintTo - glintFrom, CIRCUMFERENCE * 2]}
          strokeDashoffset={-glintFrom}
        />
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    minHeight: 420,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: Radii.xl,
    paddingHorizontal: 20,
    paddingVertical: 28,
    backgroundColor: SceneColors.copperMid,
  },
  ring: {
    width: BOX,
    height: BOX,
  },
  sweep: {
    position: "absolute",
    borderWidth: 1,
    borderColor: WarshPalette.white,
  },
  art: {
    position: "absolute",
  },
  tonight: {
    position: "absolute",
    top: MIDDLE - RADIUS - 7.5,
    left: MIDDLE - 7.5,
    width: 15,
    height: 15,
    borderRadius: 2,
    backgroundColor: WarshPalette.white,
  },
  centre: {
    ...StyleSheet.absoluteFillObject,
    paddingBottom: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  number: {
    color: WarshPalette.white,
    fontFamily: Fonts.bold,
    fontSize: 68,
    lineHeight: 76,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  numberLong: {
    fontSize: 48,
  },
  numberBefore: {
    position: "absolute",
    right: -40,
    left: -40,
  },
  label: {
    color: WarshPalette.white,
    opacity: 0.88,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(16),
    lineHeight: desktopLineHeight(24, 16),
  },
  messageRow: {
    marginTop: 28,
  },
  message: {
    maxWidth: 270,
    color: WarshPalette.white,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
    textAlign: "center",
  },
});
