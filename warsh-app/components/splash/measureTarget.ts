import { useSplashStore } from "@stores/splashStore";

export type Rect = { x: number; y: number; width: number; height: number };

/** Where the Welcome screen's logo is, or null when another screen opened. */
export function measureSplashTarget(): Promise<Rect | null> {
  const node = useSplashStore.getState().target?.current;
  if (!node) return Promise.resolve(null);
  return new Promise((resolve) => {
    // A view that is detached mid-measure never calls back.
    const timer = setTimeout(() => resolve(null), 200);
    node.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}
