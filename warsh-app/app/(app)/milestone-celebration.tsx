import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandButton } from "@components/BrandButton";
import { MilestoneCard } from "@components/celebration/MilestoneCard";
import type { IconName } from "@components/Icon";
import { useT } from "@i18n/index";
import { shouldOfferCommitmentPrompt } from "@services/commitmentPrompt";
import { useAuthStore } from "@stores/authStore";
import {
  Colors,
  FontSizes,
  Fonts,
  Radii,
  Spacing,
  WarshPalette,
} from "../../constants/theme";

type Achievement = {
  key: string;
  title: string;
  titleAr?: string;
  xpReward: number;
};


const BADGE_MAP: Record<string, IconName> = {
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

function getBadge(key: string): IconName {
  return BADGE_MAP[key] ?? "sparkles-outline";
}

export default function MilestoneCelebrationScreen() {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((state) => state.user?.id);
  const { achievements: achievementsParam, nextRoute } =
    useLocalSearchParams<{
      achievements: string;
      nextRoute: string;
    }>();

  const achievements: Achievement[] = (() => {
    try {
      return JSON.parse(achievementsParam ?? "[]");
    } catch {
      return [];
    }
  })();

  const [index, setIndex] = useState(0);
  const current = achievements[index];
  const isLast = index === achievements.length - 1;

  function handleContinue() {
    if (!isLast) {
      setIndex((value) => value + 1);
      return;
    }
    if (nextRoute === "commitment") {
      void shouldOfferCommitmentPrompt(userId).then((offer) => {
        if (offer) router.replace({ pathname: "/(app)/streak-commitment", params: { source: "celebration" } });
        else router.replace("/(app)/(tabs)");
      });
    } else if (nextRoute === "chat") {
      router.replace("/(app)/(tabs)/chat");
    } else {
      router.replace("/(app)/(tabs)");
    }
  }

  if (!current) {
    router.replace("/(app)/(tabs)");
    return null;
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.lg,
        },
      ]}
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <MilestoneCard
          key={index}
          eyebrow={t("milestones.celebration.eyebrow")}
          icon={getBadge(current.key)}
          arabic={current.titleAr ?? current.title}
          meaning={current.key in BADGE_MAP ? t(`milestones.meaning.${current.key}`) : null}
          points={t("milestones.points", { count: current.xpReward })}
          blessing={t("milestones.celebration.blessing")}
        />

        {achievements.length > 1 ? (
          <View style={styles.progress}>
            <Text style={styles.progressLabel}>
              {t("milestones.celebration.position", { index: index + 1, total: achievements.length })}
            </Text>
            <View style={styles.dots}>
              {achievements.map((_, dotIndex) => (
                <View
                  key={dotIndex}
                  style={[
                    styles.dot,
                    dotIndex === index ? styles.dotActive : null,
                  ]}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <BrandButton
          title={isLast ? t("common.continue") : t("milestones.celebration.next")}
          onPress={handleContinue}
          style={styles.cta}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.bg.primary,
    paddingHorizontal: Spacing.gutter,
    alignItems: "center",
    justifyContent: "space-between",
  },
  scroll: {
    flex: 1,
    width: "100%",
    maxWidth: 440,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.md,
    paddingBottom: Spacing.md,
  },
  progress: {
    alignItems: "center",
    gap: Spacing.sm,
  },
  progressLabel: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
  },
  dots: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
  },
  dot: {
    width: 20,
    height: 3,
    borderRadius: Radii.full,
    backgroundColor: WarshPalette.cream,
  },
  dotActive: {
    backgroundColor: WarshPalette.gold,
  },
  footer: {
    width: "100%",
    maxWidth: 440,
  },
  cta: {
    width: "100%",
  },
});
