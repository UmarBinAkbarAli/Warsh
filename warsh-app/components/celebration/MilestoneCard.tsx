import { useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { ArabicText } from "@components/ArabicText";
import { Icon, type IconName } from "@components/Icon";
import { Fonts, Radii, WarshPalette, desktopFontSize, desktopLineHeight } from "../../constants/theme";
import { during } from "../answer/answerMotion";
import { SceneColors } from "./celebrationArt";
import { Appear, RevealRtl, ease, useTimeline, type Span } from "./timeline";

// Moments in ms, from the approved Figma timeline (128:4189).
const ENDS = 1980;
const VIBRATE = { at: 740, kind: "milestone" } as const;

const CONTOURS = Array.from({ length: 13 }, (_, i) => ({
  width: 172 + 48 * i,
  height: 130 + 38 * i,
  opacity: 0.284 - 0.016 * i,
  at: 745 + 45 * i,
}));

type Props = {
  eyebrow: string;
  icon: IconName;
  arabic: string;
  /** What was achieved, in plain words. */
  meaning?: string | null;
  points: string;
  blessing: string;
};

/** A glass seal pressed onto gold leaf. Give it a new `key` for each milestone. */
export function MilestoneCard({ eyebrow, icon, arabic, meaning, points, blessing }: Props) {
  const [skipped, setSkipped] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { clock } = useTimeline({ to: ENDS, instant: skipped, vibrate: VIBRATE });

  return (
    <>
      <Appear clock={clock} span={[0, 300]}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
      </Appear>

      <Animated.View
        style={[
          styles.cardFrame,
          {
            opacity: during(clock, [0, 250], 0, 1, ease.out),
            transform: [{ scale: during(clock, [0, 400], 0.94, 1, ease.out) }],
          },
        ]}
      >
        <Pressable
          accessible={false}
          onPress={() => setSkipped(true)}
          onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
          style={styles.card}
        >
          {size.width > 0 ? <GoldLeaf {...size} /> : null}
          <Seal clock={clock} icon={icon} />

          <RevealRtl clock={clock} span={[1000, 1500]} style={styles.nameRow}>
            <ArabicText size="lg" style={styles.name} accessibilityRole="header">{arabic}</ArabicText>
          </RevealRtl>
          {meaning ? (
            <Appear clock={clock} span={[1380, 1660]} rise={10}>
              <Text style={styles.meaning}>{meaning}</Text>
            </Appear>
          ) : null}
          <Animated.View
            style={[
              styles.points,
              {
                opacity: during(clock, [1520, 1660], 0, 1, ease.out),
                transform: [{ scale: during(clock, [1520, 1780], 0.7, 1, ease.settle) }],
              },
            ]}
          >
            <Text style={styles.pointsText}>{points}</Text>
          </Animated.View>
        </Pressable>
      </Animated.View>

      <Appear clock={clock} span={[1650, 1965]} rise={18} style={styles.blessing}>
        <ArabicText size="md" style={styles.blessingArabic}>بَارَكَ اللهُ فِيكَ</ArabicText>
        <Text style={styles.blessingText}>{blessing}</Text>
      </Appear>
    </>
  );
}

function GoldLeaf({ width, height }: { width: number; height: number }) {
  const light = { x: width * 0.297, y: height * 0.0875 };
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="milestone-gold" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={width} y2={height}>
          <Stop offset="0" stopColor={WarshPalette.parchmentDeep} />
          <Stop offset="0.5" stopColor={SceneColors.goldLeafMid} />
          <Stop offset="1" stopColor={WarshPalette.gold} />
        </LinearGradient>
        <RadialGradient id="milestone-light" gradientUnits="userSpaceOnUse" cx={light.x} cy={light.y} r={330} fx={light.x} fy={light.y}>
          <Stop offset="0" stopColor={WarshPalette.white} stopOpacity={0.8} />
          <Stop offset="1" stopColor={WarshPalette.white} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#milestone-gold)" />
      <Rect width={width} height={height} fill="url(#milestone-light)" />
    </Svg>
  );
}

function Seal({ clock, icon }: { clock: Animated.Value; icon: IconName }) {
  const press: Span = [280, 560];
  const land: Span = [460, 740];
  return (
    <View style={styles.seal}>
      {CONTOURS.map(({ width, height, opacity, at }) => (
        <Animated.View
          key={width}
          pointerEvents="none"
          style={[
            styles.contour,
            {
              width,
              height: width,
              borderRadius: width / 2,
              top: SEAL_CENTRE.y - width / 2,
              left: SEAL_CENTRE.x - width / 2,
              opacity: during(clock, [at, at + 280], 0, opacity, ease.out),
              transform: [
                { rotate: "-14deg" },
                { scale: during(clock, [at, at + 420], 0.86, 1, ease.out) },
                { scaleY: height / width },
              ],
            },
          ]}
        />
      ))}
      <Animated.View
        style={[
          styles.back,
          {
            opacity: during(clock, [280, 420], 0, 1, ease.out),
            transform: [
              { rotate: during(clock, press, -26, 0, ease.in).interpolate({ inputRange: [-360, 360], outputRange: ["-360deg", "360deg"] }) },
              { scale: during(clock, press, 1.7, 1, ease.in) },
            ],
          },
        ]}
      >
        <View style={styles.tile}>
          <Svg width={TILE} height={TILE}>
            <Defs>
              <LinearGradient id="milestone-tile" x1="0.143" y1="0.143" x2="0.857" y2="0.857">
                <Stop offset="0" stopColor={SceneColors.tileBlue} />
                <Stop offset="1" stopColor={WarshPalette.navy} />
              </LinearGradient>
            </Defs>
            <Rect width={TILE} height={TILE} rx={CORNER} fill="url(#milestone-tile)" />
          </Svg>
        </View>
      </Animated.View>
      <Animated.View
        style={[
          styles.glassFrame,
          {
            opacity: during(clock, [460, 600], 0, 1, ease.out),
            transform: [{ scale: during(clock, land, 1.55, 1, ease.in) }],
          },
        ]}
      >
        <View style={styles.glass}>
          <Animated.View style={{ opacity: during(clock, [740, 980], 0, 1, ease.out) }}>
            <Icon name={icon} size={52} color={WarshPalette.navy} />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.light,
              {
                opacity: clock.interpolate({ inputRange: [1099, 1100, 1599, 1600], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }),
                transform: [{ rotate: "22deg" }, { translateX: during(clock, [1100, 1600], -170, 170, ease.inOut) }],
              },
            ]}
          >
            <Svg width={46} height={190}>
              <Defs>
                <LinearGradient id="milestone-sweep" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={WarshPalette.white} stopOpacity={0} />
                  <Stop offset="0.5" stopColor={WarshPalette.white} stopOpacity={0.75} />
                  <Stop offset="1" stopColor={WarshPalette.white} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width={46} height={190} fill="url(#milestone-sweep)" />
            </Svg>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const TILE = 108;
const GLASS = 114;
const CORNER = 30;
// The seal and its contours, measured from the top left of the seal.
const SEAL_CENTRE = { x: 70, y: 88 };

const shadow = (opacity: number, radius: number, y: number): ViewStyle => ({
  shadowColor: SceneColors.shadow,
  shadowOffset: { width: 0, height: y },
  shadowOpacity: opacity,
  shadowRadius: radius,
});

// Only browsers can blur what is behind the glass. No shadow on Android: its
// elevation shows through anything translucent.
const frosted = Platform.OS === "web" ? ({ backdropFilter: "blur(8px)" } as ViewStyle) : null;

const styles = StyleSheet.create({
  eyebrow: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    letterSpacing: 1.7,
  },
  cardFrame: {
    alignSelf: "stretch",
  },
  card: {
    minHeight: 460,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: Radii.xl,
    paddingHorizontal: 20,
    paddingVertical: 40,
    backgroundColor: SceneColors.goldLeafMid,
  },
  seal: {
    // Twice the contours' centre, so they stay centred on the card.
    width: 140,
    height: 156,
  },
  contour: {
    position: "absolute",
    borderWidth: 1,
    borderColor: SceneColors.contour,
  },
  back: {
    position: "absolute",
    top: 21,
    left: 33,
    width: TILE,
    height: TILE,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: CORNER,
    backgroundColor: WarshPalette.navy,
    transform: [{ rotate: "14deg" }],
    ...shadow(0.3, 26, 10),
    elevation: 6,
  },
  glassFrame: {
    position: "absolute",
    top: 42,
    left: 0,
    width: GLASS,
    height: GLASS,
    borderRadius: CORNER,
    // Above the tile's elevation on Android.
    zIndex: 1,
    ...(Platform.OS === "android" ? { elevation: 7, shadowColor: "transparent" } : shadow(0.2, 26, 10)),
  },
  glass: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.9)",
    borderRadius: CORNER,
    backgroundColor: "rgba(255, 255, 255, 0.5)",
    ...frosted,
  },
  light: {
    position: "absolute",
    top: -38,
    left: 34,
  },
  nameRow: {
    marginTop: 24,
  },
  name: {
    color: WarshPalette.navy,
    fontSize: desktopFontSize(38, "display"),
    lineHeight: desktopLineHeight(68, 38, "display"),
    textAlign: "center",
  },
  meaning: {
    marginTop: 8,
    color: WarshPalette.navy,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(20),
    lineHeight: desktopLineHeight(28, 20),
    textAlign: "center",
  },
  points: {
    marginTop: 20,
    borderRadius: Radii.full,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: WarshPalette.navy,
    ...shadow(0.22, 20, 8),
    elevation: 4,
  },
  pointsText: {
    color: WarshPalette.parchment,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
  },
  blessing: {
    alignSelf: "stretch",
    alignItems: "center",
    borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: WarshPalette.parchmentBg,
  },
  blessingArabic: {
    color: WarshPalette.sageDeep,
    textAlign: "center",
  },
  blessingText: {
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    textAlign: "center",
  },
});
