import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, G, Mask, Path } from "react-native-svg";

import { ArabicText } from "@components/ArabicText";
import { Icon } from "@components/Icon";
import { Fonts, Radii, WarshAlpha, WarshPalette, desktopFontSize, desktopLineHeight } from "../../constants/theme";
import { during } from "../answer/answerMotion";
import {
  INK_BOX,
  INK_FLOOD,
  INK_WASH,
  RING_AT,
  RING_BOX,
  RING_LENGTH,
  RING_PATH,
  RING_SHAPE,
  TICK_AT,
  TICK_BOX,
  TICK_LENGTH,
  TICK_PATH,
  TICK_SHAPE,
} from "./celebrationArt";
import { Appear, RevealRtl, ease, progress, useTime, useTimeline, type Span } from "./timeline";

// Moments in ms, from the approved Figma timeline (109:3481). The pen draws the
// ring first; everything from INK_AT on waits for the saved result.
const PEN_ENDS = 700;
const INK_AT = 650;
const ENDS = 2400;

const VIBRATE = { at: 1400, kind: "lessonComplete" } as const;

const STAT_SPANS: Span[] = [
  [1900, 2250],
  [1970, 2320],
  [2040, 2390],
];

type Stat = { value: number; label: string; prefix?: string };

type Props = {
  title: string;
  meaning: string;
  /** True once the lesson is saved, or saving has failed. */
  saved: boolean;
  /** Empty when there is no saved result to show. */
  stats: Stat[];
  badge?: string | null;
  note?: string | null;
  /** Already played: show the finished card. */
  instant?: boolean;
};

export function LessonCompleteCard({ title, meaning, saved, stats, badge, note, instant = false }: Props) {
  const [skipped, setSkipped] = useState(false);
  const [penReady, setPenReady] = useState(false);
  const still = instant || skipped;
  const intro = useTimeline({ to: PEN_ENDS, instant: still });
  const main = useTimeline({
    from: INK_AT,
    to: ENDS,
    play: saved && (penReady || still),
    instant: still,
    vibrate: VIBRATE,
  });
  const { clock } = main;

  useEffect(() => {
    if (!intro.started) return;
    const timer = setTimeout(() => setPenReady(true), INK_AT);
    return () => clearTimeout(timer);
  }, [intro.started]);

  return (
    <Pressable accessible={false} onPress={() => setSkipped(true)} style={styles.card}>
      {/* The ink reaches every corner by the end, however tall the card is. */}
      <Animated.View style={[styles.floor, { opacity: during(clock, [1170, 1250], 0, 1) }]} />

      <View style={styles.seal}>
        <Ink clock={clock} shape={INK_WASH} at={780} turn={24} strength={0.25} />
        <Ink clock={clock} shape={INK_FLOOD} at={800} turn={-18} strength={1} />
        <Animated.View
          style={[
            styles.ringOuter,
            {
              opacity: during(clock, [1300, 1650], 0, 1, ease.out),
              transform: [{ scale: during(clock, [1300, 1650], 0.727, 1, ease.out) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.inkDrop,
            {
              opacity: during(clock, [650, 660], 0, 1),
              transform: [{ scale: during(clock, [650, 900], 0.01, 1, ease.out) }],
            },
          ]}
        />
        <Ring intro={intro.pen} pen={main.pen} />
        <Animated.View
          style={[
            styles.penDot,
            {
              opacity: during(clock, [700, 820], 1, 0, ease.out),
              transform: [{ rotate: "45deg" }, { scale: during(intro.clock, [0, 180], 0.01, 1, ease.settle) }],
            },
          ]}
        />
      </View>

      <Appear clock={clock} span={[1400, 1750]} rise={12}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
      </Appear>
      <RevealRtl clock={clock} span={[1500, 2000]} style={styles.blessing}>
        <ArabicText size="md" style={styles.arabic}>بَارَكَ اللَّهُ فِيكَ</ArabicText>
      </RevealRtl>
      <Appear clock={clock} span={[1850, 2100]}>
        <Text style={styles.meaning}>{meaning}</Text>
      </Appear>

      {stats.length > 0 ? (
        <View style={styles.stats}>
          {stats.map((stat, index) => (
            <Appear key={stat.label} clock={clock} span={STAT_SPANS[index]} rise={16} style={styles.stat}>
              {index === 0 ? (
                <CountUp pen={main.pen} value={stat.value} prefix={stat.prefix} />
              ) : (
                <Text style={styles.statValue}>{stat.value}</Text>
              )}
              <Text style={styles.statLabel}>{stat.label}</Text>
            </Appear>
          ))}
        </View>
      ) : null}

      {badge ? (
        <Appear clock={clock} span={STAT_SPANS[2]}>
          <Text style={styles.badge}>{badge}</Text>
        </Appear>
      ) : null}
      {note ? (
        <Appear clock={clock} span={STAT_SPANS[2]} style={styles.note}>
          <Icon name="flame-outline" size={14} color={WarshPalette.gold} />
          <Text style={styles.noteText}>{note}</Text>
        </Appear>
      ) : null}

      <Corners pen={main.pen} />
    </Pressable>
  );
}

// Drawn small and scaled up: a full-size bitmap would be too heavy on a phone.
const INK_DRAWN = 300;
const INK_SCALE = INK_BOX / INK_DRAWN;

type InkProps = { clock: Animated.Value; shape: string; at: number; turn: number; strength: number };

/** Ink with an uneven edge, spreading from the ring over the whole card. */
function Ink({ clock, shape, at, turn, strength }: InkProps) {
  const span: Span = [at, at + 450];
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ink,
        {
          opacity: during(clock, [at - 10, at], 0, strength),
          transform: [
            { rotate: during(clock, span, turn, 0, ease.out).interpolate({ inputRange: [-360, 360], outputRange: ["-360deg", "360deg"] }) },
            { scale: during(clock, span, 0.09 * INK_SCALE, INK_SCALE, ease.inOut) },
          ],
        },
      ]}
    >
      <Svg width={INK_DRAWN} height={INK_DRAWN} viewBox={`0 0 ${INK_BOX} ${INK_BOX}`}>
        <Path d={shape} fill={WarshPalette.navy} />
      </Svg>
    </Animated.View>
  );
}

const dash = (length: number, from: number, to: number) => ({
  strokeDasharray: [Math.max(0.01, (to - from) * length), length * 2],
  strokeDashoffset: -from * length,
});

/** The reed-pen ring and tick, and the gold glint that runs round the ring. */
function Ring({ intro, pen }: { intro: Animated.Value; pen: Animated.Value }) {
  const drawn = progress(useTime(intro), [200, PEN_ENDS]);
  const t = useTime(pen, INK_AT);
  const tick = progress(t, [1150, 1400], ease.out);
  const glintOn = t >= 1400 && t < 2000;
  const head = progress(t, [1400, 1850]);

  return (
    <Svg width={RING_BOX} height={RING_BOX} style={styles.ring}>
      <Defs>
        <Mask id="lesson-ring" maskUnits="userSpaceOnUse" x={0} y={0} width={RING_BOX} height={RING_BOX}>
          <Path d={RING_PATH} fill="none" stroke={WarshPalette.white} strokeWidth={9} strokeLinecap="round" {...dash(RING_LENGTH, 0, drawn)} />
        </Mask>
        <Mask id="lesson-tick" maskUnits="userSpaceOnUse" x={0} y={0} width={TICK_BOX} height={TICK_BOX}>
          <Path d={TICK_PATH} fill="none" stroke={WarshPalette.white} strokeWidth={8} strokeLinecap="round" {...dash(TICK_LENGTH, 0, tick)} />
        </Mask>
      </Defs>
      {drawn > 0 ? (
        <G mask={drawn < 1 ? "url(#lesson-ring)" : undefined}>
          <Path d={RING_SHAPE} fill={WarshPalette.gold} transform={`translate(${RING_AT.x} ${RING_AT.y})`} />
        </G>
      ) : null}
      {glintOn ? (
        <G opacity={1 - progress(t, [1800, 1950], ease.out)}>
          <Path
            d={RING_PATH}
            fill="none"
            stroke={WarshPalette.cream}
            strokeOpacity={0.45}
            strokeWidth={1.5}
            strokeLinecap="round"
            {...dash(RING_LENGTH, progress(t, [1500, 2000]), head)}
          />
          <Path
            d={RING_PATH}
            fill="none"
            stroke={WarshPalette.cream}
            strokeWidth={2.25}
            strokeLinecap="round"
            {...dash(RING_LENGTH, progress(t, [1440, 1900]), head)}
          />
        </G>
      ) : null}
      {tick > 0 ? (
        <G transform={`translate(${(RING_BOX - TICK_BOX) / 2} ${(RING_BOX - TICK_BOX) / 2})`}>
          <G mask={tick < 1 ? "url(#lesson-tick)" : undefined}>
            <Path d={TICK_SHAPE} fill={WarshPalette.parchment} transform={`translate(${TICK_AT.x} ${TICK_AT.y})`} />
          </G>
        </G>
      ) : null}
    </Svg>
  );
}

const CORNER_LENGTH = 26 + 26 + Math.PI * 3;

/** Two fine gold corners that draw themselves once the card is inked. */
function Corners({ pen }: { pen: Animated.Value }) {
  const drawn = progress(useTime(pen, INK_AT), [1250, 1600], ease.out);
  if (drawn === 0) return null;
  const line = { fill: "none", stroke: WarshPalette.gold, strokeLinecap: "round" as const, ...dash(CORNER_LENGTH, 0, drawn) };
  return (
    <>
      <Svg pointerEvents="none" width={34} height={34} style={styles.cornerTop}>
        <Path d="M1 33V7A6 6 0 0 1 7 1H33" {...line} />
      </Svg>
      <Svg pointerEvents="none" width={34} height={34} style={styles.cornerBottom}>
        <Path d="M33 1V27A6 6 0 0 1 27 33H1" {...line} />
      </Svg>
    </>
  );
}

function CountUp({ pen, value, prefix = "" }: { pen: Animated.Value; value: number; prefix?: string }) {
  const shown = Math.round(value * progress(useTime(pen, INK_AT), [1950, 2400], ease.out));
  return (
    <Text style={styles.statValue} accessibilityLabel={`${prefix}${value}`}>
      {prefix}
      {shown}
    </Text>
  );
}

const SEAL = 132;

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: Radii.xl,
    paddingHorizontal: 20,
    paddingVertical: 36,
  },
  floor: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: WarshPalette.navy,
  },
  seal: {
    width: SEAL,
    height: SEAL,
    alignItems: "center",
    justifyContent: "center",
  },
  ink: {
    position: "absolute",
    top: (SEAL - INK_DRAWN) / 2,
    left: (SEAL - INK_DRAWN) / 2,
    width: INK_DRAWN,
    height: INK_DRAWN,
  },
  ringOuter: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderColor: WarshAlpha.goldBorder,
    borderRadius: SEAL / 2,
  },
  inkDrop: {
    position: "absolute",
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: WarshPalette.navyDeep,
  },
  ring: {
    position: "absolute",
  },
  penDot: {
    position: "absolute",
    top: SEAL / 2 - 4.5,
    left: SEAL / 2 + 46.25 - 4.5,
    width: 9,
    height: 9,
    borderRadius: 1,
    backgroundColor: WarshPalette.gold,
  },
  title: {
    marginTop: 24,
    color: WarshPalette.white,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(28),
    lineHeight: desktopLineHeight(34, 28),
    textAlign: "center",
  },
  blessing: {
    marginTop: 8,
  },
  arabic: {
    color: WarshPalette.parchment,
    fontSize: desktopFontSize(26, "display"),
    lineHeight: desktopLineHeight(40, 26, "display"),
    textAlign: "center",
  },
  meaning: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    textAlign: "center",
  },
  stats: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8,
    marginTop: 32,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingVertical: 14,
    backgroundColor: WarshAlpha.onNavySurfaceFaint,
  },
  statValue: {
    color: WarshPalette.parchment,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(24),
    lineHeight: desktopLineHeight(30, 24),
    fontVariant: ["tabular-nums"],
    // Keeps "+10" from turning into "10+" in Urdu.
    writingDirection: "ltr",
  },
  statLabel: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  badge: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radii.full,
    backgroundColor: WarshPalette.sage,
    color: WarshPalette.creamBg,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(12),
    overflow: "hidden",
  },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
  },
  noteText: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
  },
  cornerTop: {
    position: "absolute",
    top: 11.5,
    left: 11.5,
  },
  cornerBottom: {
    position: "absolute",
    right: 11.5,
    bottom: 11.5,
  },
});
