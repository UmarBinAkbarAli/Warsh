import type { IconName } from "@components/Icon";

const MILESTONE_ICONS: Record<string, IconName> = {
  first_lesson: "book-outline",
  first_chapter: "sparkles-outline",
  streak_3: "flame-outline",
  streak_7: "flame-outline",
  streak_30: "trophy-outline",
  xp_100: "sparkles-outline",
  xp_500: "star-outline",
  xp_1000: "moon-outline",
  lessons_10: "library-outline",
  first_noor: "leaf-outline",
  first_shadow_repeat: "mic-outline",
  first_spoken_lesson: "chatbubble-ellipses-outline",
  phrases_10: "chatbubble-outline",
  phrases_50: "chatbubbles-outline",
  phrases_100: "ribbon-outline",
  phrases_250: "medal-outline",
  phrases_500: "trophy-outline",
};

/** False for a milestone the server added after this version was built. */
export const isKnownMilestone = (key: string) => key in MILESTONE_ICONS;

export const milestoneIcon = (key: string): IconName => MILESTONE_ICONS[key] ?? "sparkles-outline";
