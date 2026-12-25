import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import { initialWindowMetrics } from "react-native-safe-area-context";
import Svg, { Defs, G, Mask, Path } from "react-native-svg";

import { useSplashStore } from "@stores/splashStore";
import { WarshBrand, WarshPalette } from "../../constants/theme";
import { measureSplashTarget } from "./measureTarget";
import {
  DOTS,
  FADE_MS,
  GLIDE_MS,
  HOLD_MS,
  LETTERS,
  LOGO_HEIGHT,
  LOGO_SCALE,
  LOGO_WIDTH,
  LOGO_X,
  LOGO_Y,
  REVEAL_DELAY_MS,
  REVEAL_MS,
  SPLASH_BOX,
  SPLASH_SEEN_KEY,
  STILL_MIN_MS,
  WORDMARK,
  WORDMARK_AT,
  WRITING_ENDS,
} from "./splashArt";

// A busy frame must slow the pen down, not make it skip part of a letter.
const MAX_FRAME_MS = 34;

const progress = (t: number, [start, end]: readonly [number, number]) =>
  Math.min(1, Math.max(0, (t - start) / (end - start)));
const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const settle = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Android centres its own splash on the whole screen, but the app may stop at
// the navigation bar. Shift the drawing so the logo does not hop between them.
const MAX_CENTRE_SHIFT = 48;
function centreShift(stageHeight: number) {
  // The app always starts at the top edge, under the status bar. Do not read
  // the insets here: this early they can still be reported as zero.
  const shift = (Dimensions.get("screen").height - stageHeight) / 2;
  // Anything larger is split screen or a floating window, not a system bar.
  return Math.abs(shift) <= MAX_CENTRE_SHIFT ? shift : 0;
}

/** The calligraphy at time `t`: finished letters are plain shapes, the one being written is masked. */
function Logo({ t }: { t: number }) {
  return (
    <Svg width={SPLASH_BOX} height={SPLASH_BOX} viewBox={`0 0 ${SPLASH_BOX} ${SPLASH_BOX}`}>
      <G transform={`translate(${LOGO_X} ${LOGO_Y}) scale(${LOGO_SCALE})`}>
        {LETTERS.map(({ key, d, penWidth, strokes }) => {
          if (t <= strokes[0].at[0]) return null;
          if (t >= strokes[strokes.length - 1].at[1]) {
            return <Path key={key} d={d} fillRule="evenodd" fill={WarshBrand.logoGold} />;
          }
          return (
            <G key={key}>
              <Defs>
                <Mask id={`splash-${key}`} maskUnits="userSpaceOnUse" x={-20} y={-20} width={1088} height={752}>
                  {strokes.map((stroke) => {
                    const drawn = easeInOut(progress(t, stroke.at));
                    if (drawn <= 0) return null;
                    return (
                      <Path
                        key={stroke.length}
                        d={stroke.d}
                        fill="none"
                        stroke={WarshPalette.white}
                        strokeWidth={penWidth}
                        strokeDasharray={[stroke.length, stroke.length]}
                        strokeDashoffset={stroke.length * (1 - drawn)}
                      />
                    );
                  })}
                </Mask>
              </Defs>
              <Path d={d} fillRule="evenodd" fill={WarshBrand.logoGold} mask={`url(#splash-${key})`} />
            </G>
          );
        })}
        {DOTS.map(({ key, d, cx, cy, at }) => {
          const p = progress(t, at);
          if (p <= 0) return null;
          const drop = -70 * (1 - easeOut(p));
          return (
            <Path
              key={key}
              d={d}
              fill={WarshBrand.logoGold}
              transform={`translate(${cx} ${cy + drop}) scale(${Math.max(0.001, settle(p))}) translate(${-cx} ${-cy})`}
            />
          );
        })}
      </G>
    </Svg>
  );
}

/**
 * Covers the app from launch until its first screen is ready. The first launch
 * writes the logo out; later launches show it finished. When Welcome is what
 * opened, the logo glides onto that screen's own logo.
 */
export function SplashOverlay({ appReady }: { appReady: boolean }) {
  const done = useSplashStore((state) => state.done);
  const routed = (useSegments() as string[]).length > 0;

  const [t, setT] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const stage = useRef<View>(null);
  const [shift, setShift] = useState(() =>
    initialWindowMetrics ? centreShift(initialWindowMetrics.frame.height) : 0
  );
  const leaving = useRef(false);
  const [paper] = useState(() => new Animated.Value(1));
  const [logo] = useState(() => new Animated.Value(1));
  const [word] = useState(() => new Animated.Value(1));
  const [glide] = useState(() => new Animated.Value(0));
  const [to, setTo] = useState({ x: 0, y: 0, scale: 1 });

  useEffect(() => {
    let frame = 0;
    let active = true;
    const { allowRouting } = useSplashStore.getState();

    async function start() {
      const [seen, reduceMotion] = await Promise.all([
        AsyncStorage.getItem(SPLASH_SEEN_KEY).catch(() => "1"),
        AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
      ]);
      if (!active) return;

      if (seen || reduceMotion) {
        // Android has been showing the logo alone, so only the name fades in.
        word.setValue(0);
        setT(WRITING_ENDS);
        Animated.timing(word, { toValue: 1, duration: 150, useNativeDriver: true }).start();
        allowRouting();
        await wait(STILL_MIN_MS);
        if (active) setDrawn(true);
        return;
      }

      let elapsed = 0;
      let last: number | null = null;
      const tick = (now: number) => {
        elapsed = Math.min(WRITING_ENDS, elapsed + Math.min(MAX_FRAME_MS, last === null ? 0 : now - last));
        last = now;
        setT(elapsed);
        if (elapsed < WRITING_ENDS) {
          frame = requestAnimationFrame(tick);
          return;
        }
        void AsyncStorage.setItem(SPLASH_SEEN_KEY, "1").catch(() => {});
        // The logo rests now, so this is the moment to mount the first screen.
        allowRouting();
        void wait(HOLD_MS).then(() => {
          if (active) setDrawn(true);
        });
      };
      frame = requestAnimationFrame(tick);
    }

    void start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!drawn || !appReady || !routed || leaving.current) return;
    leaving.current = true;
    const { finish } = useSplashStore.getState();

    async function leave() {
      // Let the new screen lay out before measuring it.
      await wait(80);
      const [target, reduceMotion, origin] = await Promise.all([
        measureSplashTarget(),
        AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
        new Promise<{ x: number; y: number; width: number; height: number }>((resolve) =>
          stage.current?.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }))
        ),
      ]);

      if (!target || reduceMotion) {
        Animated.parallel(
          [paper, logo, word].map((value) =>
            Animated.timing(value, { toValue: 0, duration: FADE_MS, useNativeDriver: true })
          )
        ).start(finish);
        return;
      }

      // The Welcome logo is drawn "contain", so match the size it really has.
      const scale = Math.min(target.width / LOGO_WIDTH, target.height / LOGO_HEIGHT);
      setTo({
        x: target.x + target.width / 2 - (origin.x + origin.width / 2),
        y: target.y + target.height / 2 - (origin.y + origin.height / 2 + shift),
        scale,
      });
      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(word, { toValue: 0, duration: 160, useNativeDriver: true }),
          Animated.timing(glide, {
            toValue: 1,
            duration: GLIDE_MS,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(paper, {
            toValue: 0,
            delay: REVEAL_DELAY_MS,
            duration: REVEAL_MS,
            useNativeDriver: true,
          }),
        ]).start(finish);
      });
    }

    void leave();
  }, [drawn, appReady, routed]);

  if (done) return null;

  const wordIn = easeOut(progress(t, WORDMARK_AT));

  return (
    <View
      ref={stage}
      collapsable={false}
      style={styles.stage}
      onLayout={(event) => setShift(centreShift(event.nativeEvent.layout.height))}
      accessible
      accessibilityLabel="Warsh"
      importantForAccessibility="yes"
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.paper, { opacity: paper }]} />
      <Animated.View
        style={[
          styles.art,
          { top: "50%", marginTop: shift - SPLASH_BOX / 2 },
          {
            opacity: logo,
            transform: [
              { translateX: glide.interpolate({ inputRange: [0, 1], outputRange: [0, to.x] }) },
              { translateY: glide.interpolate({ inputRange: [0, 1], outputRange: [0, to.y] }) },
              { scale: glide.interpolate({ inputRange: [0, 1], outputRange: [1, to.scale] }) },
            ],
          },
        ]}
      >
        <Logo t={t} />
      </Animated.View>
      <Animated.View style={[styles.art, { top: "50%", marginTop: shift - SPLASH_BOX / 2, opacity: word }]}>
        <View style={{ opacity: wordIn, transform: [{ translateY: 8 * (1 - wordIn) }] }}>
          <Svg width={SPLASH_BOX} height={SPLASH_BOX} viewBox={`0 0 ${SPLASH_BOX} ${SPLASH_BOX}`}>
            <Path d={WORDMARK} fill={WarshPalette.ink} />
          </Svg>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    elevation: 1000,
  },
  paper: {
    backgroundColor: WarshPalette.creamBg,
  },
  art: {
    position: "absolute",
    width: SPLASH_BOX,
    height: SPLASH_BOX,
  },
});
