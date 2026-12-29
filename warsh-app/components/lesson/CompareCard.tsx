import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";

import { ArabicText } from "@components/ArabicText";
import { useT } from "@i18n/index";
import { compareSideBySide, compareTiles, type CompareExample, type CompareTile } from "@services/compareCard";
import { CompareColors, Fonts, Spacing, WarshPalette, desktopFontSize, desktopLineHeight } from "../../constants/theme";

type Props = {
  /** The card's Arabic title, for example "فِي / عَلَى". */
  title?: string;
  examples: CompareExample[];
  language: "en" | "ur";
};

/** Two or more forms side by side (Figma: "Compare two forms", 3:6490). */
export function CompareCard({ title, examples, language }: Props) {
  const tiles = compareTiles(title, examples);
  const sideBySide = compareSideBySide(examples);

  return (
    <View style={styles.grid}>
      {tiles.map((tile, i) => (
        <Tile key={i} tile={tile} tinted={i % 2 === 0} half={sideBySide} language={language} />
      ))}
    </View>
  );
}

type TileProps = { tile: CompareTile; tinted: boolean; half: boolean; language: "en" | "ur" };

function Tile({ tile: { distance, word, example }, tinted, half, language }: TileProps) {
  const t = useT();
  const direction = language === "ur" ? styles.rtl : styles.ltr;
  const pointing = distance ? pointingWord(example.meaning, distance, language) : null;

  return (
    <View style={[styles.tile, half ? styles.half : styles.full, tinted ? styles.tinted : styles.plain]}>
      {distance ? (
        <>
          <Text style={[styles.label, tinted ? styles.labelTinted : styles.labelPlain]}>
            {t(distance === "near" ? "player.compareNear" : "player.compareFar")}
          </Text>
          <Distance far={distance === "far"} />
        </>
      ) : null}
      {word ? (
        <>
          <ArabicText style={styles.word}>{word}</ArabicText>
          {pointing ? <Text style={[styles.wordMeaning, direction]}>{pointing}</Text> : null}
          <View style={styles.rule} />
          <ArabicText style={styles.phrase}>{example.ar}</ArabicText>
        </>
      ) : (
        <ArabicText style={styles.word}>{example.ar}</ArabicText>
      )}
      {example.translit ? <Text style={styles.translit}>{example.translit}</Text> : null}
      {example.meaning ? (
        <Text style={[word ? styles.meaning : styles.wordMeaning, direction]}>{example.meaning}</Text>
      ) : null}
    </View>
  );
}

/** "this", "those": the first word of the example's own meaning, which fits its number. */
function pointingWord(meaning: string | undefined, distance: "near" | "far", language: "en" | "ur") {
  if (language === "ur") return distance === "near" ? "یہ" : "وہ";
  return meaning?.match(/^(this|that|these|those)\b/i)?.[0].toLowerCase() ?? null;
}

/** The speaker, and the thing pointed at, close by or further off. */
function Distance({ far }: { far: boolean }) {
  const gap = far ? 30 : 6;
  return (
    <View aria-hidden style={styles.distance}>
      <Svg width={64} height={28}>
        <Circle cx={10} cy={14} r={6} fill={WarshPalette.navy} />
        <Line x1={18} y1={14} x2={18 + gap} y2={14} stroke={WarshPalette.gold} strokeWidth={2} strokeDasharray={[3, 3]} />
        <Rect x={20 + gap} y={8} width={12} height={12} rx={2} fill={WarshPalette.gold} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 10,
    marginTop: Spacing.xl,
  },
  tile: {
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  half: { width: "48.6%" },
  full: { width: "100%" },
  tinted: { backgroundColor: WarshPalette.correctBg, borderColor: CompareColors.sageLine },
  plain: { backgroundColor: WarshPalette.white, borderColor: CompareColors.beigeLine },
  label: {
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(11),
    lineHeight: desktopLineHeight(14, 11),
    letterSpacing: 1,
  },
  labelTinted: { color: CompareColors.sageLabel },
  labelPlain: { color: WarshPalette.goldText },
  distance: { width: 64, height: 28 },
  word: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(30, "display"),
    lineHeight: desktopLineHeight(48, 30, "display"),
    textAlign: "center",
  },
  wordMeaning: {
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    textAlign: "center",
  },
  rule: {
    alignSelf: "stretch",
    height: 1,
    marginTop: 8,
    marginBottom: 6,
    backgroundColor: CompareColors.beigeLine,
  },
  phrase: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(22, "display"),
    lineHeight: desktopLineHeight(36, 22, "display"),
    textAlign: "center",
  },
  translit: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  meaning: {
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
    textAlign: "center",
  },
  ltr: { writingDirection: "ltr" },
  rtl: { writingDirection: "rtl" },
});
