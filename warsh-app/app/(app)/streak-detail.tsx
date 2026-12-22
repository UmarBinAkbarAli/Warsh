import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Colors, FontSizes, Fonts, LineHeights, Radii, Spacing, WarshPalette, WarshAlpha } from "../../constants/theme";
import api from "@services/api";
import { useT } from "@i18n/index";
import { StreakWeekRow } from "@components/StreakWeekRow";
import { ScreenHeader } from "@components/ScreenHeader";
import { useWebLayout, useWebPageStyle } from "@components/WebPage";

interface StreakData {
  streak: number;
  longestStreak: number;
  streakFreezes: number;
  lastActiveDate: string | null;
}

type Award = { key: string; xpReward: number; earned: boolean };

export default function StreakDetailScreen() {
  const insets = useSafeAreaInsets();
  // A Reading page on web (design system › Web layout).
  const webLayout = useWebLayout();
  const readingStyle = useWebPageStyle("reading");
  const router = useRouter();
  const t = useT();

  const [data, setData] = useState<StreakData | null>(null);
  const [milestones, setMilestones] = useState<(Award & { days: number })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/api/achievements").then((res) => {
      const awards: Award[] = res.data.data.achievements;
      setMilestones(awards
        .filter(a => /^streak_(3|7|30)$/.test(a.key))
        .map(a => ({ ...a, days: Number(a.key.slice(7)) }))
        .sort((a, b) => a.days - b.days));
    }).catch(() => setMilestones([]));
    api
      .get("/api/progress")
      .then((res) => {
        const d = res.data.data;
        setData({
          streak: d.streak ?? 0,
          longestStreak: d.longestStreak ?? 0,
          streakFreezes: d.streakFreezes ?? 0,
          lastActiveDate: d.lastActiveDate ?? null,
        });
      })
      .catch(() => {
        setData({ streak: 0, longestStreak: 0, streakFreezes: 0, lastActiveDate: null });
      })
      .finally(() => setLoading(false));
  }, []);

  const currentStreak = data?.streak ?? 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title="Streak · الاستمرار" style={webLayout.isWeb ? [readingStyle, styles.webHeaderRow] : null} />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          webLayout.isWeb && readingStyle,
          { paddingBottom: insets.bottom + Spacing.xxl },
        ]}
      >
        {/* Hero */}
        <View style={styles.heroSection}>
          <Ionicons name="flame-outline" size={40} color={WarshPalette.gold} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={styles.heroNumber}>{loading ? "—" : currentStreak}</Text>
          <Text style={styles.heroSubtitle}>day streak</Text>
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, styles.statCardHalf]}>
            <Text style={styles.statLabel}>Longest Streak</Text>
            <Text style={styles.statValue}>{loading ? "—" : (data?.longestStreak ?? 0)}</Text>
            <Text style={styles.statUnit}>days</Text>
          </View>
          <View style={[styles.statCard, styles.statCardHalf]}>
            <Text style={styles.statLabel}>Streak Freezes</Text>
            <Text style={styles.statValue}>{loading ? "—" : (data?.streakFreezes ?? 0)}</Text>
            <Text style={styles.statUnit}>
              {!loading && (data?.streakFreezes ?? 0) === 0 ? t("streak.freezeEarnHint") : t("streak.freezeRemaining")}
            </Text>
          </View>
        </View>

        {/* This Week */}
        <Text style={styles.sectionHeader}>This Week</Text>
        <View style={[styles.card, styles.weekCard]}>
          <StreakWeekRow streak={currentStreak} lastActiveDate={data?.lastActiveDate ?? null} />
        </View>

        {/* Streak Milestones */}
        {milestones.length > 0 && <>
        <Text style={styles.sectionHeader}>Streak Milestones</Text>
        <View style={styles.card}>
          {milestones.map((m, idx) => {
            const achieved = m.earned;
            return (
              <View key={m.days}>
                {idx > 0 ? <View style={styles.divider} /> : null}
                <View
                  style={[
                    styles.milestoneRow,
                    achieved ? styles.milestoneRowAchieved : null,
                  ]}
                >
                  <Ionicons name="flame-outline" size={18} color={achieved ? WarshPalette.gold : WarshPalette.subtleBrown} style={styles.milestoneEmoji} />
                  <Text style={[styles.milestoneLabel, achieved ? styles.milestoneLabelAchieved : null]}>
                    {m.days} day streak
                  </Text>
                  <Text style={[styles.milestoneXp, achieved ? styles.milestoneXpAchieved : null]}>
                    {t("milestones.points", { count: m.xpReward })}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        </>}
        {/* How streaks work */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>How streaks work</Text>
          <Text style={styles.infoBody}>
            Complete your daily goal to maintain your streak. A new day starts at 4 AM.
            Miss a day? Use a streak freeze to protect it.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: WarshPalette.parchmentBg,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: WarshPalette.defaultCardBorder,
  },
  headerTitle: {
    fontFamily: Fonts.bold,
    fontSize: FontSizes.h1,
    lineHeight: LineHeights.h1,
    color: WarshPalette.ink,
    flex: 1,
    textAlign: "center",
    marginHorizontal: Spacing.sm,
  },

  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  webHeaderRow: {
    borderBottomWidth: 0,
    paddingTop: 36,
  },

  // Hero
  heroSection: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  heroEmoji: {
    fontSize: 56,
    lineHeight: 68,
  },
  heroNumber: {
    fontFamily: Fonts.bold,
    fontSize: 64,
    color: WarshPalette.ink,
    lineHeight: 72,
    marginTop: Spacing.xs,
  },
  heroSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: FontSizes.h2,
    lineHeight: LineHeights.h2,
    color: WarshPalette.bodyBrown,
    marginTop: 2,
  },

  // Stats row
  statsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  statCard: {
    backgroundColor: WarshPalette.white,
    borderRadius: Radii.md,
    borderWidth: 0.5,
    borderColor: WarshPalette.defaultCardBorder,
    padding: Spacing.md,
    alignItems: "center",
  },
  statCardHalf: {
    flex: 1,
  },
  statLabel: {
    fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
    color: WarshPalette.subtleBrown,
    textAlign: "center",
    marginBottom: 4,
  },
  statValue: {
    fontFamily: Fonts.bold,
    fontSize: 28,
    color: WarshPalette.ink,
    lineHeight: 34,
  },
  statUnit: {
    fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
    color: WarshPalette.subtleBrown,
    marginTop: 2,
  },

  // Section header
  sectionHeader: {
    fontFamily: Fonts.bold,
    fontSize: FontSizes.caption,
    color: WarshPalette.goldText,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
    marginLeft: 2,
    marginTop: Spacing.sm,
  },

  weekCard: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.xl,
  },

  // Milestones card
  card: {
    backgroundColor: WarshPalette.white,
    borderRadius: Radii.md,
    borderWidth: 0.5,
    borderColor: WarshPalette.defaultCardBorder,
    marginBottom: Spacing.xl,
    overflow: "hidden",
  },
  divider: {
    height: 0.5,
    backgroundColor: WarshPalette.defaultCardBorder,
    marginHorizontal: Spacing.md,
  },
  milestoneRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  milestoneRowAchieved: {
    backgroundColor: WarshAlpha.goldWash,
  },
  milestoneEmoji: {
    width: 24,
    textAlign: "center",
  },
  milestoneLabel: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyL,
    color: WarshPalette.bodyBrown,
  },
  milestoneLabelAchieved: {
    fontFamily: Fonts.semiBold,
    color: WarshPalette.ink,
  },
  milestoneXp: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyM,
    color: WarshPalette.subtleBrown,
  },
  milestoneXpAchieved: {
    color: WarshPalette.goldText,
  },

  // Info card
  infoCard: {
    backgroundColor: WarshPalette.parchmentBg,
    borderRadius: Radii.md,
    borderWidth: 0.5,
    borderColor: WarshPalette.defaultCardBorder,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  infoTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyL,
    color: WarshPalette.ink,
    marginBottom: Spacing.xs,
  },
  infoBody: {
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    color: WarshPalette.bodyBrown,
    lineHeight: LineHeights.bodyM,
  },
});
