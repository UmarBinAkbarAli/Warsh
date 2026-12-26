import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { useSplashStore } from "@stores/splashStore";
import { measureSplashTarget } from "./measureTarget";
import {
  FADE_MS,
  GLIDE_MS,
  HOLD_MS,
  LOGO_HEIGHT,
  LOGO_WIDTH,
  REVEAL_DELAY_MS,
  REVEAL_MS,
  SPLASH_SEEN_KEY,
} from "./splashArt";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * On web the splash is already on the page (public/index.html), so it can play
 * while the bundle downloads. This only waits for it to finish, then hands over
 * to the app: gliding onto the Welcome logo, or fading out.
 */
export function SplashOverlay({ appReady }: { appReady: boolean }) {
  const done = useSplashStore((state) => state.done);
  const routed = (useSegments() as string[]).length > 0;
  const [drawn, setDrawn] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    let active = true;
    const { allowRouting } = useSplashStore.getState();
    const splash = document.getElementById("warsh-splash");
    const writing = document.documentElement.classList.contains("splash-write");

    async function start() {
      if (splash && writing) {
        const strokes = splash.querySelectorAll(".ws-pen, .ws-dot, .ws-word");
        await Promise.all(
          Array.from(strokes).flatMap((node) =>
            node.getAnimations().map((animation) => animation.finished.catch(() => undefined))
          )
        );
        if (!active) return;
        try {
          window.localStorage.setItem(SPLASH_SEEN_KEY, "1");
        } catch {
          // Storage is blocked: the logo is simply written again next time.
        }
        allowRouting();
        await wait(HOLD_MS);
      } else {
        allowRouting();
      }
      if (active) setDrawn(true);
    }

    void start();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!drawn || !appReady || !routed || leaving.current) return;
    leaving.current = true;

    async function leave() {
      const { finish } = useSplashStore.getState();
      const splash = document.getElementById("warsh-splash");
      if (!splash) {
        finish();
        return;
      }
      splash.style.pointerEvents = "none";
      // Let the new screen lay out before measuring it.
      await wait(80);
      const target = prefersReducedMotion() ? null : await measureSplashTarget();
      const art = splash.querySelector<SVGElement>(".ws-art");
      const paper = splash.querySelector<HTMLElement>(".ws-paper");
      const word = splash.querySelector<SVGElement>(".ws-word");
      const logo = splash.querySelector<SVGElement>(".ws-logo");
      splash.querySelector(".ws-bar")?.remove();

      if (!target || !art || !paper || !word || !logo) {
        await splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: "forwards" }).finished;
        finish();
        return;
      }

      const from = art.getBoundingClientRect();
      // The Welcome logo is drawn "contain", so match the size it really has.
      const scale = Math.min(target.width / LOGO_WIDTH, target.height / LOGO_HEIGHT);
      const x = target.x + target.width / 2 - (from.x + from.width / 2);
      const y = target.y + target.height / 2 - (from.y + from.height / 2);
      word.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
      paper.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: REVEAL_DELAY_MS,
        duration: REVEAL_MS,
        fill: "forwards",
      });
      art.animate(
        [{ transform: "none" }, { transform: `translate(${x}px, ${y}px) scale(${scale})` }],
        { duration: GLIDE_MS, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }
      );
      await wait(REVEAL_DELAY_MS + REVEAL_MS);
      finish();
    }

    void leave();
  }, [drawn, appReady, routed]);

  useEffect(() => {
    if (done) document.getElementById("warsh-splash")?.remove();
  }, [done]);

  return null;
}
