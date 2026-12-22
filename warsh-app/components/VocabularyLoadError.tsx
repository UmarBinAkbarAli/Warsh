import { Ionicons } from "@expo/vector-icons";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLanguage } from "@services/language";
import { useT } from "@i18n/index";
import { Fonts, FontSizes, LineHeights, Spacing, WarshPalette } from "../constants/theme";
import { BrandButton } from "./BrandButton";

const symbols = { word: "book-outline", review: "layers-outline", search: "search-outline" } as const;

export function VocabularyLoadError({ kind, onRetry }: {
  kind: keyof typeof symbols | "missing";
  onRetry: () => void;
}) {
  const t = useT();
  const urdu = useLanguage() === "ur";
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      contentContainerStyle={styles.content}>
      <View style={styles.badge}>
        <Ionicons name={symbols[kind === "missing" ? "word" : kind]} size={24} color={WarshPalette.goldText} />
      </View>
      <Text accessibilityRole="alert" style={[styles.title, urdu && styles.urduTitle]}>{t(`vocabulary.failure.${kind}`)}</Text>
      <Text style={[styles.hint, urdu && styles.urduHint]}>{t(kind === "missing" ? "vocabulary.missingHelp" : "vocabulary.retryHelp")}</Text>
      {kind !== "missing" && <BrandButton title={t("common.retry")} onPress={onRetry} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%", maxWidth: 480, alignSelf: "center",
    paddingHorizontal: Spacing.xl, paddingTop: Spacing.xxxl * 2, paddingBottom: Spacing.xxxl,
  },
  badge: {
    alignSelf: "center", width: 56, height: 56, borderRadius: 28, backgroundColor: WarshPalette.parchmentSoft,
    alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg,
  },
  title: { textAlign: "center", color: WarshPalette.ink, fontFamily: Fonts.semiBold, fontSize: FontSizes.h2, lineHeight: LineHeights.h2 },
  urduTitle: { fontFamily: Fonts.arabicBold, fontSize: 24, lineHeight: 38, writingDirection: "rtl" },
  urduHint: { fontFamily: Fonts.arabic, fontSize: 21, lineHeight: 34, writingDirection: "rtl" },
  hint: {
    textAlign: "center", color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM, lineHeight: LineHeights.bodyM, marginTop: Spacing.sm, marginBottom: Spacing.xl,
  },
});
