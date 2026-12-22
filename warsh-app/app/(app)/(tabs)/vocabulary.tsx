import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { TextInput } from "react-native-paper";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@components/Icon";
import { Image } from "expo-image";
import { ArabicText } from "@components/ArabicText";
import { PlayButton } from "@components/PlayButton";
import { Colors, FontSizes, Fonts, LineHeights, Radii, Spacing, WarshPalette, WebLayout } from "../../../constants/theme";
import { getVocabularyWords, getWordOfDay, getSRSDueWords } from "@services/api";
import { useTranslationLanguage, pickTranslation } from "@services/language";
import { StatusBarBacking } from "@components/StatusBarBacking";
import { useT } from "@i18n/index";
import { WebGrid, useWebLayout, useWebPageStyle } from "@components/WebPage";

// ─── topic catalog ──────────────────────────────────────────────────────────

export const TOPIC_CATALOG = [
  { key: "people",      labelAr: "النَّاس",                   labelEn: "People",         labelUr: "???" },
  { key: "family",      labelAr: "العَائِلَة",                 labelEn: "Family",         labelUr: "??????" },
  { key: "body",        labelAr: "الجِسْم",                   labelEn: "Body",           labelUr: "???" },
  { key: "home",        labelAr: "البَيْت",                   labelEn: "Home",           labelUr: "???" },
  { key: "food",        labelAr: "الطَّعَام",                  labelEn: "Food",           labelUr: "?????" },
  { key: "time",        labelAr: "الزَّمَن",                   labelEn: "Time",           labelUr: "???" },
  { key: "nature",      labelAr: "الطَّبِيعَة",                labelEn: "Nature",         labelUr: "????" },
  { key: "worship",     labelAr: "العِبَادَة",                 labelEn: "Worship",        labelUr: "?????" },
  { key: "quranic",     labelAr: "مُصْطَلَحَات قُرْآنِيَّة",   labelEn: "Quranic Terms",  labelUr: "????? ????????" },
  { key: "verbs",       labelAr: "الأَفْعَال",                 labelEn: "Verbs",          labelUr: "?????" },
  { key: "travel",      labelAr: "السَّفَر",                   labelEn: "Travel",         labelUr: "???" },
  { key: "masjid",      labelAr: "المَسْجِد",                  labelEn: "Masjid",         labelUr: "????" },
  { key: "marketplace", labelAr: "السُّوق",                   labelEn: "Marketplace",    labelUr: "?????" },
  { key: "school",      labelAr: "المَدْرَسَة",                labelEn: "School",         labelUr: "?????" },
  { key: "numbers",     labelAr: "الأَعْدَاد",                 labelEn: "Numbers",        labelUr: "?????" },
  { key: "colors",      labelAr: "الأَلْوَان",                 labelEn: "Colors",         labelUr: "???" },
];

// ─── types ───────────────────────────────────────────────────────────────────

export function getTopicLabel(topicKey: string, language: "en" | "ur", t: ReturnType<typeof useT>) {
  if (language !== "ur") {
    return TOPIC_CATALOG.find((topic) => topic.key === topicKey)?.labelEn ?? topicKey;
  }

  switch (topicKey) {
    case "people":
      return t("vocabulary.topicPeople");
    case "family":
      return t("vocabulary.topicFamily");
    case "body":
      return t("vocabulary.topicBody");
    case "home":
      return t("vocabulary.topicHome");
    case "food":
      return t("vocabulary.topicFood");
    case "time":
      return t("vocabulary.topicTime");
    case "nature":
      return t("vocabulary.topicNature");
    case "worship":
      return t("vocabulary.topicWorship");
    case "quranic":
      return t("vocabulary.topicQuranic");
    case "verbs":
      return t("vocabulary.topicVerbs");
    case "travel":
      return t("vocabulary.topicTravel");
    case "masjid":
      return t("vocabulary.topicMasjid");
    case "marketplace":
      return t("vocabulary.topicMarketplace");
    case "school":
      return t("vocabulary.topicSchool");
    case "numbers":
      return t("vocabulary.topicNumbers");
    case "colors":
      return t("vocabulary.topicColors");
    default:
      return TOPIC_CATALOG.find((topic) => topic.key === topicKey)?.labelEn ?? topicKey;
  }
}

interface VocabWord {
  id: string;
  arabic: string;
  arabicPlain: string;
  transliteration: string;
  translationEn: string;
  translationUr: string;
  wordType: string;
  gender?: string | null;
  rootLetters?: string | null;
  imageUrl?: string | null;
  topicCategories: string[];
  quranicExample?: {
    surahNumber: number;
    surahNameEn: string;
    ayahNumber: number;
    ayahArabic: string;
    translationEn: string;
  } | null;
}

// ─── word row ─────────────────────────────────────────────────────────────────

function WordRow({ word, language, onPress }: { word: VocabWord; language: "en" | "ur"; onPress?: () => void }) {
  const t = useT();
  const inner = (
    <View style={styles.wordCard}>
      <View style={styles.wordCardContent}>
        {word.imageUrl ? (
          <Image source={{ uri: word.imageUrl }} style={styles.wordImage} contentFit="contain" cachePolicy="disk" />
        ) : null}
        <View style={styles.wordTextContent}>
          <View style={styles.wordTopRow}>
            <View style={styles.wordArabicRow}>
              <ArabicText size="md" style={styles.wordArabic}>{word.arabic}</ArabicText>
              <PlayButton text={word.arabic} wordId={word.id} size={18} />
            </View>
            {word.rootLetters ? (
              <Text style={styles.rootText}>{t("vocabulary.root", { value: word.rootLetters })}</Text>
            ) : null}
          </View>
          <Text style={styles.meaningText}>{pickTranslation(word, language)}</Text>
          <Text style={styles.detailText}>{word.transliteration}</Text>
        </View>
      </View>
    </View>
  );
  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.75}>{inner}</TouchableOpacity>
    );
  }
  return inner;
}

// ─── word of day card ────────────────────────────────────────────────────────

/** `wide`: laptop web, where the word and its ayah sit side by side. */
function WordOfDayCard({ word, language, onPress, wide = false }: { word: VocabWord; language: "en" | "ur"; onPress?: () => void; wide?: boolean }) {
  const t = useT();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={onPress ? 0.8 : 1} style={wide ? styles.wotdWide : null}>
      <View style={[styles.wotdCard, wide && styles.wotdCardWide]}>
        <View style={wide ? styles.wotdWord : null}>
        <Text style={styles.wotdLabel}>{t("vocabulary.wordOfDay")}</Text>
        {word.imageUrl ? (
          <Image source={{ uri: word.imageUrl }} style={styles.wotdImage} contentFit="contain" cachePolicy="disk" />
        ) : null}
        <View style={styles.wotdArabicRow}>
          <ArabicText size="xl" style={styles.wotdArabic}>{word.arabic}</ArabicText>
          <PlayButton text={word.arabic} wordId={word.id} size={28} />
        </View>
        <Text style={styles.wotdMeaning}>{pickTranslation(word, language)}</Text>
        <Text style={styles.wotdTranslit}>{word.transliteration}</Text>
        </View>
        {word.quranicExample ? (
          <View style={[styles.wotdAyah, wide && styles.wotdAyahWide]}>
            <ArabicText size="sm" style={styles.wotdAyahText}>{word.quranicExample.ayahArabic}</ArabicText>
            <Text style={styles.wotdAyahRef}>
              {word.quranicExample.surahNameEn} · {word.quranicExample.surahNumber}:{word.quranicExample.ayahNumber}
            </Text>
            {onPress && wide ? <Text style={styles.wotdTapHint}>{t("vocabulary.tapToExplore")}</Text> : null}
          </View>
        ) : null}
        {onPress && !wide ? (
          <Text style={styles.wotdTapHint}>{t("vocabulary.tapToExplore")}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// ─── topic grid ───────────────────────────────────────────────────────────────

function TopicGrid({ language, wordCounts, onPress }: { language: "en" | "ur"; wordCounts: Record<string, number>; onPress: (key: string) => void }) {
  const t = useT();
  // Two columns on phones; the shared web grid widens it to 2 / 3 / 4.
  return (
    <WebGrid phoneColumns={2} gap={Spacing.md}>
      {TOPIC_CATALOG.map((topic) => (
        <TouchableOpacity
          key={topic.key}
          style={styles.topicCard}
          onPress={() => onPress(topic.key)}
          activeOpacity={0.75}
        >
          <ArabicText size="sm" style={styles.topicArabic}>{topic.labelAr}</ArabicText>
          <Text style={styles.topicEnglish}>{getTopicLabel(topic.key, language, t)}</Text>
          {wordCounts[topic.key] != null ? (
            <Text style={styles.topicCount}>
              {t("vocabulary.wordCount", {
                count: wordCounts[topic.key],
                suffix: wordCounts[topic.key] !== 1 ? "s" : "",
              })}
            </Text>
          ) : null}
        </TouchableOpacity>
      ))}
    </WebGrid>
  );
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function VocabularyScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const language = useTranslationLanguage();
  const t = useT();
  const [query, setQuery] = useState("");
  const [wordOfDay, setWordOfDay] = useState<VocabWord | null>(null);
  const [searchResults, setSearchResults] = useState<VocabWord[]>([]);
  const [allWords, setAllWords] = useState<VocabWord[]>([]);
  const [srsDueCount, setSrsDueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [countsLoading, setCountsLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const webLayout = useWebLayout();
  const collectionStyle = useWebPageStyle("collection");

  useFocusEffect(
    useCallback(() => {
      fetchInitialData();
    }, [])
  );

  async function fetchAllWords(): Promise<VocabWord[]> {
    const collected: VocabWord[] = [];
    let page = 1;
    while (true) {
      const res = await getVocabularyWords({ page });
      const words: VocabWord[] = res.data.data;
      collected.push(...words);
      if (!res.data.meta?.hasMore) break;
      page += 1;
    }
    return collected;
  }

  // The word of the day and the review card come back in one round trip; the
  // topic counts need every page of the word bank, so they fill in afterwards
  // instead of holding the whole tab on a spinner.
  async function fetchInitialData() {
    setLoading(allWords.length === 0 && !wordOfDay);
    fetchAllWords()
      .then(setAllWords)
      .catch(() => {})
      .finally(() => setCountsLoading(false));
    try {
      const [wotdRes, srsRes] = await Promise.all([
        getWordOfDay().catch(() => null),
        getSRSDueWords().catch(() => ({ data: { data: [] } })),
      ]);
      if (wotdRes) setWordOfDay(wotdRes.data.data);
      setSrsDueCount((srsRes.data.data as unknown[]).length);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    getVocabularyWords({ search: q })
      .then((res) => setSearchResults(res.data.data))
      .catch(() => setSearchResults([]))
      .finally(() => setSearching(false));
  }, [query]);

  const wordCounts: Record<string, number> = {};
  for (const word of allWords) {
    for (const topic of word.topicCategories) {
      wordCounts[topic] = (wordCounts[topic] ?? 0) + 1;
    }
  }

  const isSearching = query.trim().length >= 2;

  const reviewCard =
    srsDueCount > 0 ? (
      <TouchableOpacity
        style={[styles.reviewCard, webLayout.isDesktop && styles.sideCard]}
        onPress={() => router.push("/(app)/vocabulary/review")}
        activeOpacity={0.8}
      >
        <View style={styles.reviewCardLeft}>
          <Icon name="repeat-outline" size={22} color={WarshPalette.sage} />
          <View style={{ marginLeft: Spacing.sm }}>
            <Text style={styles.reviewCardTitle}>{t("vocabulary.review")}</Text>
            <Text style={styles.reviewCardCount}>{t("vocabulary.reviewReady", { count: srsDueCount, suffix: srsDueCount !== 1 ? "s" : "" })}</Text>
          </View>
        </View>
        <Text style={styles.reviewCardCta}>{t("vocabulary.begin")}</Text>
      </TouchableOpacity>
    ) : null;
  const wordsStat = (
    <View style={[styles.statBox, webLayout.isDesktop && styles.statBoxSide]}>
      <Text style={styles.statValue}>{countsLoading && allWords.length === 0 ? "—" : allWords.length}</Text>
      <Text style={styles.statLabel}>{t("vocabulary.wordsInBank")}</Text>
    </View>
  );
  const topicsStat = (
    <View style={[styles.statBox, webLayout.isDesktop && styles.statBoxSide]}>
      <Text style={styles.statValue}>16</Text>
      <Text style={styles.statLabel}>{t("vocabulary.topics")}</Text>
    </View>
  );
  const myWordsCard = (
    <TouchableOpacity
      style={[styles.myWordsCard, webLayout.isDesktop && styles.sideCard]}
      onPress={() => router.push("/(app)/vocabulary/my-words")}
      activeOpacity={0.8}
    >
      <View style={styles.myWordsLeft}>
        <Icon name="bookmark-outline" size={22} color={WarshPalette.gold} />
        <View style={{ marginLeft: Spacing.sm, flexShrink: 1 }}>
          <Text style={styles.myWordsTitle}>{t("vocabulary.myWords")}</Text>
          <Text style={styles.myWordsSub}>{t("vocabulary.myWordsSub")}</Text>
        </View>
      </View>
      <Text style={styles.myWordsCta}>{t("common.view")} ›</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          webLayout.isWeb && collectionStyle,
          {
            paddingTop: webLayout.isWeb ? 40 : insets.top + Spacing.xl,
            paddingBottom: webLayout.isWeb ? 48 : insets.bottom + 90,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{t("vocabulary.freeForever")}</Text>
          <Text style={styles.title}>{t("vocabulary.title")}</Text>
          <ArabicText size="md" style={styles.titleAr}>مُفْرَدَات</ArabicText>
        </View>

        {/* Search */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push("/(app)/vocabulary/search")}
          style={webLayout.isDesktop ? styles.searchWeb : null}
        >
          <View pointerEvents="none">
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("vocabulary.searchPlaceholder")}
              accessibilityLabel={t("a11y.searchWords")}
              mode="outlined"
              dense
              editable={false}
              left={<TextInput.Icon icon={({ size, color }) => <Icon name="search-outline" size={size} color={color} />} />}
              style={[styles.searchInput, { backgroundColor: Colors.bg.surface }]}
            />
          </View>
        </TouchableOpacity>

        {loading && !isSearching ? (
          <View accessibilityLabel={t("common.loading")} accessibilityRole="progressbar">
            <View style={[styles.skeleton, styles.skeletonHero]} />
            <View style={styles.statsRow}>
              <View style={[styles.skeleton, styles.skeletonStat]} />
              <View style={[styles.skeleton, styles.skeletonStat]} />
            </View>
            <View style={[styles.skeleton, styles.skeletonRow]} />
            <View style={styles.skeletonGrid}>
              {Array.from({ length: 6 }, (_, index) => (
                <View key={index} style={[styles.skeleton, styles.skeletonTile]} />
              ))}
            </View>
          </View>
        ) : isSearching ? (
          /* Search results */
          <View style={{ marginTop: Spacing.lg }}>
            {searching ? (
              <ActivityIndicator color={WarshPalette.gold} />
            ) : searchResults.length > 0 ? (
              searchResults.map((w) => (
                <WordRow
                  key={w.id}
                  word={w}
                  language={language}
                  onPress={() => router.push(`/(app)/vocabulary/word/${w.id}`)}
                />
              ))
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>{t("vocabulary.noWordsFound")}</Text>
                <Text style={styles.emptyCopy}>{t("vocabulary.tryDifferentSpelling")}</Text>
              </View>
            )}
          </View>
        ) : (
          <>
            {/* Laptop web (design system › Web layout): Today's word takes the
                main column, and review, the counts and My Words stack beside it.
                Below 1024px everything stacks, as on the phone. */}
            {webLayout.isDesktop ? (
              <View style={styles.topRow}>
                <View style={styles.topMain}>
                  {wordOfDay ? (
                    <WordOfDayCard
                      wide
                      word={wordOfDay}
                      language={language}
                      onPress={() => router.push(`/(app)/vocabulary/word/${wordOfDay.id}`)}
                    />
                  ) : null}
                </View>
                <View style={styles.topSide}>
                  {reviewCard}
                  {wordsStat}
                  {topicsStat}
                  {myWordsCard}
                </View>
              </View>
            ) : (
              <>
                {wordOfDay ? (
                  <View style={{ marginTop: Spacing.lg }}>
                    <WordOfDayCard
                      word={wordOfDay}
                      language={language}
                      onPress={() => router.push(`/(app)/vocabulary/word/${wordOfDay.id}`)}
                    />
                  </View>
                ) : null}
                {reviewCard}
                <View style={styles.statsRow}>
                  {wordsStat}
                  {topicsStat}
                </View>
                {myWordsCard}
              </>
            )}

            {/* Browse by Topic */}
            <Text style={styles.sectionTitle}>{t("vocabulary.browseByTopic")}</Text>
            <TopicGrid
              language={language}
              wordCounts={wordCounts}
              onPress={(key) => router.push(`/(app)/vocabulary/${key}`)}
            />

            {/* Footer */}
            <Text style={styles.footer}>{t("vocabulary.footer")}</Text>
          </>
        )}
      </ScrollView>
      <StatusBarBacking />
    </View>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Loading placeholders in the shape of the content they stand in for.
  skeleton: {
    borderRadius: Radii.md,
    backgroundColor: WarshPalette.parchmentSoft,
  },
  skeletonHero: {
    height: 196,
    marginTop: Spacing.lg,
  },
  skeletonStat: {
    flex: 1,
    height: 72,
  },
  skeletonRow: {
    height: 64,
    marginTop: Spacing.md,
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.xl,
  },
  skeletonTile: {
    width: "48%",
    height: 88,
  },
  screen: { flex: 1, backgroundColor: Colors.bg.primary },
  content: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xl * 2 },

  header: { marginBottom: Spacing.lg },
  eyebrow: {
    color: WarshPalette.goldText, fontFamily: Fonts.bold,
    fontSize: FontSizes.label, textTransform: "uppercase",
  },
  title: {
    marginTop: 2, color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.h1, lineHeight: LineHeights.h1,
  },
  titleAr: { color: WarshPalette.goldText, marginTop: 0 },

  searchInput: {
    marginBottom: Spacing.sm,
  },

  // Word of Day
  wotdCard: {
    padding: Spacing.lg, borderRadius: Radii.md,
    borderWidth: 1, borderColor: WarshPalette.gold + "55",
    backgroundColor: WarshPalette.parchmentBg,
  },
  wotdLabel: {
    color: WarshPalette.goldText, fontFamily: Fonts.bold,
    fontSize: FontSizes.caption, textTransform: "uppercase",
    marginBottom: Spacing.sm,
  },
  wotdArabicRow: {
    flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", marginBottom: Spacing.xs,
  },
  wotdArabic: { color: WarshPalette.ink, flex: 1 },
  wotdMeaning: {
    color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.h3, lineHeight: LineHeights.h3,
  },
  wotdTranslit: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM, fontStyle: "italic", marginTop: 2,
  },
  wotdAyah: {
    marginTop: Spacing.md, paddingTop: Spacing.md,
    borderTopWidth: 0.5, borderTopColor: WarshPalette.parchmentCardBorder,
  },
  wotdAyahText: { color: WarshPalette.ink, textAlign: "right" },
  wotdAyahRef: {
    marginTop: 4, color: WarshPalette.goldText, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption,
  },
  wotdTapHint: {
    marginTop: Spacing.sm, color: WarshPalette.goldText,
    fontFamily: Fonts.regular, fontSize: FontSizes.caption,
    textAlign: "right",
  },

  // SRS Review card
  reviewCard: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", padding: Spacing.md,
    borderRadius: Radii.md, borderWidth: 1,
    borderColor: WarshPalette.sage + "55",
    backgroundColor: WarshPalette.sageTintBg,
    marginTop: Spacing.md,
  },
  reviewCardLeft: { flexDirection: "row", alignItems: "center" },
  reviewCardTitle: {
    color: WarshPalette.sage, fontFamily: Fonts.display,
    fontSize: FontSizes.bodyL,
  },
  reviewCardCount: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
  },
  reviewCardCta: {
    color: WarshPalette.sage, fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyL,
  },

  // Stats
  statsRow: { flexDirection: "row", gap: Spacing.md, marginTop: Spacing.lg, marginBottom: Spacing.lg },
  statBox: {
    flex: 1, padding: Spacing.md, borderRadius: Radii.sm,
    borderWidth: 1, borderColor: WarshPalette.defaultCardBorder,
    backgroundColor: WarshPalette.white,
  },
  statValue: {
    color: WarshPalette.sage, fontFamily: Fonts.bold,
    fontSize: FontSizes.h2, lineHeight: LineHeights.h2,
    fontVariant: ["lining-nums", "tabular-nums"],
  },
  statLabel: {
    marginTop: Spacing.xs, color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular, fontSize: FontSizes.caption,
  },

  // My Words card
  myWordsCard: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", padding: Spacing.md,
    borderRadius: Radii.md, borderWidth: 1,
    borderColor: WarshPalette.gold + "55",
    backgroundColor: WarshPalette.parchmentBg,
    marginBottom: Spacing.lg,
  },
  myWordsLeft: { flexDirection: "row", alignItems: "center", flexShrink: 1, marginRight: Spacing.sm },
  myWordsTitle: {
    color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.bodyL,
  },
  myWordsSub: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
  },
  myWordsCta: {
    flexShrink: 0, color: WarshPalette.goldText, fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyL,
  },

  // Section
  sectionTitle: {
    color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.h3, lineHeight: LineHeights.h3,
    marginBottom: Spacing.md,
  },

  // Topic grid
  topicCard: {
    flex: 1, padding: Spacing.md, borderRadius: Radii.md,
    borderWidth: 0.5, borderColor: WarshPalette.parchmentCardBorder,
    backgroundColor: WarshPalette.parchmentBg, minHeight: 80,
    justifyContent: "center",
  },
  topicArabic: { color: WarshPalette.ink, textAlign: "right", marginBottom: 2 },
  topicEnglish: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM, lineHeight: LineHeights.bodyM,
  },
  topicCount: {
    marginTop: 2, color: WarshPalette.goldText,
    fontFamily: Fonts.regular, fontSize: FontSizes.caption,
  },

  // Word card
  wordCard: {
    marginBottom: Spacing.sm, padding: Spacing.md,
    borderRadius: Radii.md, borderWidth: 0.5,
    borderColor: WarshPalette.parchmentCardBorder,
    backgroundColor: WarshPalette.parchmentBg,
  },
  wordCardContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  wordTextContent: { flex: 1, minWidth: 0 },
  wordImage: { width: 72, height: 72, borderRadius: Radii.sm },
  wordTopRow: {
    flexDirection: "row-reverse", alignItems: "center",
    justifyContent: "space-between", gap: Spacing.sm,
  },
  wordArabicRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  wordArabic: { color: WarshPalette.ink },
  rootText: {
    flexShrink: 1, color: WarshPalette.goldText,
    fontFamily: Fonts.regular, fontSize: FontSizes.caption,
  },
  meaningText: {
    marginTop: Spacing.xs, color: WarshPalette.ink,
    fontFamily: Fonts.display, fontSize: FontSizes.bodyL,
    lineHeight: LineHeights.bodyL,
  },
  detailText: {
    color: WarshPalette.bodyBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM, fontStyle: "italic",
  },
  wotdImage: { width: "100%", height: 150, marginBottom: Spacing.sm },

  // Laptop web top row
  searchWeb: { maxWidth: WebLayout.readingMax },
  topRow: { flexDirection: "row", alignItems: "stretch", gap: WebLayout.gridGap, marginTop: Spacing.lg, marginBottom: Spacing.lg },
  topMain: { flex: 2, minWidth: 0 },
  topSide: { flex: 1, minWidth: 0, gap: WebLayout.gridGap },
  sideCard: { marginTop: 0, marginBottom: 0 },
  // Side stats keep their content height and share any spare room, so the
  // column ends level with Today's word.
  statBoxSide: { flexBasis: "auto", justifyContent: "center" },
  wotdWide: { flex: 1 },
  wotdCardWide: { flex: 1, flexDirection: "row", gap: Spacing.xl },
  wotdWord: { flex: 1, minWidth: 0 },
  wotdAyahWide: {
    flex: 1, minWidth: 0, marginTop: 0, paddingTop: 0, justifyContent: "center",
    borderTopWidth: 0, borderStartWidth: 0.5, borderStartColor: WarshPalette.parchmentCardBorder,
    paddingStart: Spacing.xl,
  },

  // Empty
  emptyCard: {
    padding: Spacing.lg, borderRadius: Radii.md,
    borderWidth: 1, borderColor: WarshPalette.defaultCardBorder,
    backgroundColor: WarshPalette.white,
  },
  emptyTitle: {
    color: WarshPalette.ink, fontFamily: Fonts.display,
    fontSize: FontSizes.h3,
  },
  emptyCopy: {
    marginTop: Spacing.xs, color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular, fontSize: FontSizes.bodyM,
  },

  footer: {
    marginTop: Spacing.xl, textAlign: "center",
    color: WarshPalette.subtleBrown, fontFamily: Fonts.regular,
    fontSize: FontSizes.caption, fontStyle: "italic",
  },
});
