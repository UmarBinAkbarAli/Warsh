import type { RefObject } from "react";
import type { View } from "react-native";
import { create } from "zustand";

interface SplashStore {
  /** False while the logo is being written: mounting a screen then would drop frames. */
  canRoute: boolean;
  /** True once the splash has left the screen. */
  done: boolean;
  /** The logo on the Welcome screen, which the splash logo glides onto. */
  target: RefObject<View | null> | null;
  allowRouting: () => void;
  finish: () => void;
  setTarget: (target: RefObject<View | null> | null) => void;
}

// Shared by the splash overlay (root layout), the launch route (app/index.tsx)
// and the Welcome screen.
export const useSplashStore = create<SplashStore>()((set) => ({
  canRoute: false,
  done: false,
  target: null,
  allowRouting: () => set({ canRoute: true }),
  finish: () => set({ canRoute: true, done: true }),
  setTarget: (target) => set({ target }),
}));
