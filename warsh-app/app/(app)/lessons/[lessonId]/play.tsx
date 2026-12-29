import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, BackHandler, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextStyle, useWindowDimensions, View } from "react-native";
import { Icon } from "@components/Icon";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import api, { API_BASE_URL, isSubscriptionRequiredError, subscriptionRequiredRoute } from "@services/api";
import { AnswerContours, AnswerProgressFill, AnswerRise, AnsweredWord } from "@components/answer/AnswerFeedback";
import { useAnswerMotion } from "@components/answer/answerMotion";
import { AnswerOptions, type AnswerTone } from "@components/answer/AnswerOptions";
import { ArabicText } from "@components/ArabicText";
import { BrandButton } from "@components/BrandButton";
import { PlayButton } from "@components/PlayButton";
import { ShadowRepeatExercise } from "@components/ShadowRepeatExercise";
import { StreakWeekRow } from "@components/StreakWeekRow";
import { getConversationLab, LabCanDoCard, LabIntroScreen, LabListenAndPhrases, LabSpeakAndMission } from "@components/ConversationLab";
import { Animation, Colors, Fonts, FontSizes, LineHeights, Radii, Spacing, WarshAlpha, WarshPalette, desktopFontSize, desktopLineHeight } from "../../../../constants/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CHECKPOINT_MAX_BEAT, CHECKPOINT_MIN_BEAT, lessonCheckpointKey } from "@services/lessonCheckpoint";
import { enableReminders, fireMilestoneNotification } from "@services/notifications";
import { analyticsErrorCode, track as sendAnalyticsEvent, trackLessonStarted, trackLessonCompleted, trackMilestoneUnlocked } from "@services/analytics";
import { pickLocalized, useLanguage, useTranslationLanguage } from "@services/language";
import { useT } from "@i18n/index";
import { prefetchCatalogAudio, prefetchRemoteAudio } from "@services/audioCache";
import { prefetchChapter } from "@services/chapterPrefetch";
import { useAuthStore } from "@stores/authStore";
import { shouldOfferCommitmentPrompt } from "@services/commitmentPrompt";
import { DialogTextButton, useWebDialog } from "@components/WebDialog";
import { useWebPageStyle, webShellMode } from "@components/WebPage";

// ---------------------------------------------------------------------------
// API response shape — content is the raw warsh-content-schema v1.0 blob
// ---------------------------------------------------------------------------
type RawLesson = {
  id: string;
  title: string;
  titleUr?: string;
  titleAr?: string;
  xpReward: number;
  template: string;
  chapterId?: string;
  content: Record<string, unknown> | null;
  isCompleted?: boolean;
  isChapterTest?: boolean;
  isSkippedByPlacement?: boolean;
};

export type LessonPreviewPosition = {
  beat: number;
  cardIndex: number;
  exerciseIndex: number;
  closeStep: number;
};

/**
 * Studio's phone preview. The lesson comes from the editor instead of the API,
 * and nothing is recorded: no progress, checkpoint, XP or analytics.
 */
export type LessonPreview = {
  lesson: RawLesson;
  /** A new object moves the player to that screen. */
  jump: LessonPreviewPosition | null;
  onPosition: (position: LessonPreviewPosition) => void;
};

const noAnalytics = (_event: string, _props?: Record<string, unknown>) => {};

type CompletionResult = {
  xpEarned: number;
  chapterBonusXp: number;
  chapterJustCompleted: boolean;
  nextChapterId?: string | null;
  totalXp: number;
  currentStreak: number;
  streakCelebration: boolean;
  lessonsCompletedToday?: number;
  newAchievements: { key: string; title: string; titleAr?: string; xpReward: number }[];
  dailyGoalMet: boolean;
};

type FailResult = {
  correctCount: number;
  totalScored: number;
  requiredCorrect: number;
};

type SelectedAnswer = string | string[] | Record<string, string> | null;

// ---------------------------------------------------------------------------
// Internal types kept only for renderers that need typed pairs/tokens
// ---------------------------------------------------------------------------
type MatchingPair = { left: string; right: string };
type ParseToken   = { word: string; label: string; gloss?: string };
type LessonLanguage = "en" | "ur";
type TranslateFn = ReturnType<typeof useT>;

// ---------------------------------------------------------------------------
// Raw exercise helper functions — read warsh-content-schema v1.0 directly
// ---------------------------------------------------------------------------
type RawEx = Record<string, any>;

function exType(ex: RawEx): string { return ex.type as string; }

// Discover swipe tuning. Commit on either a quarter-screen drag or a fling;
// at the ends the card follows the finger at a third speed and springs back.
const SWIPE_COMMIT_RATIO = 0.25;
const SWIPE_COMMIT_VELOCITY = 0.3;
const SWIPE_EDGE_RESISTANCE = 0.35;

function localizedText(value: any, language: "en" | "ur"): string | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  return pickLocalized(value.en as string | undefined, value.ur as string | undefined, language) || undefined;
}

function exWrongExpl(ex: RawEx, language: "en" | "ur"): string | undefined {
  return localizedText(ex.explanation_on_wrong, language) ?? localizedText(ex.explanation, language);
}

/** Prefix prose with a Unicode direction mark so the paragraph direction follows the
 *  meaning language rather than whichever script happens to come first. */
function withDirectionMark(text: string, language: "en" | "ur"): string {
  // Android resolves direction per paragraph, so the mark has to follow every
  // line break too, not just open the string.
  const mark = language === "ur" ? "‏" : "‎";
  return mark + text.replace(/\n/g, `\n${mark}`);
}

// Extracts just what's needed to prefetch a discover card's image + autoplay audio ahead of time.
// Mirrors the field extraction in renderDiscover() so the prefetch cache key matches the real play call.
function discoverCardPrefetchFields(card: Record<string, any> | undefined, language: "en" | "ur") {
  if (!card) return { imageUrl: undefined, audioUrl: undefined, arabicText: undefined, transliteration: undefined };
  const cardType = card.type as string | undefined;
  const text    = card.text    as Record<string, any> | undefined;
  const concept = card.concept as Record<string, any> | undefined;
  const titleObj = card.title  as Record<string, any> | undefined;
  const examples = card.examples as Array<Record<string, any>> | undefined;

  const imageUrl = resolveDiscoverImage(card.image_url as string | undefined);
  const audioUrl = card.audio_url as string | undefined;

  let arabicText: string | undefined;
  let transliteration: string | undefined;
  if (cardType === "GRAMMAR_NOTE") {
    arabicText = titleObj?.ar as string | undefined;
  } else if (cardType === "SENTENCE") {
    arabicText = text?.ar as string | undefined;
    transliteration = text?.translit as string | undefined;
  } else {
    arabicText = (text?.ar ?? concept?.ar ?? examples?.[0]?.ar) as string | undefined;
    transliteration = text?.translit as string | undefined;
  }

  return { imageUrl, audioUrl, arabicText, transliteration };
}

function roleLabel(role: string, t: TranslateFn): string {
  switch (role) {
    case "ADJECTIVE":
      return t("player.roleAdjective");
    case "CONJUNCTION":
      return t("player.roleConjunction");
    case "DEMONSTRATIVE":
      return t("player.roleDemonstrative");
    case "INTERJECTION":
      return t("player.roleInterjection");
    case "LITERARY_DEVICE":
      return t("player.roleLiteraryDevice");
    case "NOUN":
      return t("player.roleNoun");
    case "OBJECT":
      return t("player.roleObject");
    case "PARTICLE":
      return t("player.roleParticle");
    case "PLACE_ZARF":
      return t("player.rolePlaceZarf");
    case "POSSESSIVE":
      return t("player.rolePossessive");
    case "PREDICATE":
      return t("player.rolePredicate");
    case "PREPOSITION":
      return t("player.rolePreposition");
    case "PRONOUN":
      return t("player.rolePronoun");
    case "RELATIVE_PRONOUN":
      return t("player.roleRelativePronoun");
    case "SUBJECT":
      return t("player.roleSubject");
    case "TIME_ZARF":
      return t("player.roleTimeZarf");
    case "VERB":
      return t("player.roleVerb");
    case "VOCATIVE":
      return t("player.roleVocative");
    default:
      return role;
  }
}

/** The prompt plus the language it is written in: strings from `t()` follow the UI
 *  language, authored content follows the meaning language. */
function exPrompt(ex: RawEx, language: LessonLanguage, uiLanguage: LessonLanguage, t: TranslateFn): { text: string | undefined; language: LessonLanguage } {
  const authored = (text: string | undefined) => ({ text, language });
  const ui = (text: string) => ({ text, language: uiLanguage });
  const type = exType(ex);
  if (type === "TAP_TRANSLATION") {
    if ((ex.direction as string | undefined) === "en_to_ar") {
      return ui(t("player.prompt.whichArabicMeans", { value: localizedText(ex.prompt, language) ?? "" }));
    }
    return ui(t("player.prompt.whatArabicMeans"));
  }
  if (type === "TRUE_FALSE") return authored(localizedText(ex.statement, language));
  if (type === "FILL_BLANK") return authored(localizedText(ex.hint, language));
  if (type === "BUILD_SENTENCE") return authored(localizedText(ex.target_translation, language));
  if (type === "MATCHING") {
    // Some REVIEW boards pair Arabic with Arabic (a topic with its chapter), so
    // "with its meaning" would describe the wrong task.
    const right = (ex.right_column as Array<any> | undefined) ?? [];
    const meaningsAreArabic = right.length > 0 && right.every((item) => isArabicOnly(localizedText(item, language)));
    return ui(t(meaningsAreArabic ? "player.prompt.matchPairs" : "player.prompt.matchArabicMeaning"));
  }
  if (type === "GRAMMAR_PARSE") return ui(t("player.prompt.tagEachWord"));
  if (type === "MATCH_AYAH") return ui(t("player.prompt.matchAyahMeaning"));
  if (type === "AUDIO_RECOGNITION") return ui(t("player.prompt.audioMeaning"));
  if (type === "WRITE_ARABIC") return authored(localizedText(ex.prompt, language));
  if (type === "HARAKAH_PLACEMENT") return ui(t("player.prompt.harakah"));
  if (type === "WORD_ORDER") return authored(localizedText(ex.context, language));
  if (type === "TRANSLATE_TO_ARABIC") return authored(localizedText(ex.source, language));
  if (type === "IDENTIFY_ROOT") return ui(t("player.prompt.identifyRoot"));
  if (type === "CONVERSATION_BUILDER") return ui(t("player.prompt.conversationReply"));
  return authored(undefined);
}

type ExInstruction = {
  heading?: string;
  headingLanguage: LessonLanguage;
  /** Authored line under the heading: a quoted sentence or a plain context line. */
  detail?: string;
  detailLanguage: LessonLanguage;
  detailStyle: "quote" | "plain";
  /** Authored text shown inside the Arabic card instead of above it. */
  cardText?: string;
  cardItalic?: boolean;
};

// The heading tells the learner what to do; authored prose moves under it or
// into the Arabic card. TAP_TRANSLATION keeps its single quiet prompt line.
function exInstruction(ex: RawEx, language: LessonLanguage, uiLanguage: LessonLanguage, t: TranslateFn): ExInstruction {
  const type = exType(ex);
  const base = { headingLanguage: uiLanguage, detailLanguage: language, detailStyle: "plain" as const };
  if (type === "TRUE_FALSE") {
    return { ...base, heading: t("player.prompt.trueFalse"), cardText: localizedText(ex.statement, language) };
  }
  if (type === "FILL_BLANK") {
    return { ...base, heading: t("player.prompt.fillBlank"), cardText: localizedText(ex.hint, language), cardItalic: true };
  }
  if (type === "BUILD_SENTENCE") {
    const target = localizedText(ex.target_translation, language);
    return { ...base, heading: t("player.prompt.buildSentence"), detail: target, detailStyle: "quote" };
  }
  if (type === "WORD_ORDER") {
    return { ...base, heading: t("player.prompt.wordOrder"), detail: localizedText(ex.context, language) };
  }
  if (type === "TRANSLATE_TO_ARABIC") {
    return { ...base, heading: t("player.prompt.translate"), detail: localizedText(ex.source, language), detailStyle: "quote" };
  }
  if (type === "MATCHING") {
    const prompt = exPrompt(ex, language, uiLanguage, t).text;
    const pairsOnly = prompt === t("player.prompt.matchPairs");
    return { ...base, heading: prompt, detail: pairsOnly ? undefined : t("player.prompt.matchPairs"), detailLanguage: uiLanguage };
  }
  const prompt = exPrompt(ex, language, uiLanguage, t);
  return { ...base, heading: prompt.text, headingLanguage: prompt.language };
}

function exArabicText(ex: RawEx): string | undefined {
  const t = exType(ex);
  if (t === "TAP_TRANSLATION") {
    if ((ex.direction as string | undefined) === "en_to_ar") return undefined;
    return (ex.prompt as any)?.ar as string | undefined;
  }
  if (t === "TRUE_FALSE") return ((ex.statement as any)?.ar_example as any)?.ar as string | undefined;
  if (t === "FILL_BLANK") return ex.sentence_ar as string | undefined;
  if (t === "SHADOW_REPEAT") return (ex.phrase as any)?.ar as string | undefined;
  if (t === "MATCH_AYAH") return (ex.ayah_fragment as any)?.ar as string | undefined;
  if (t === "HARAKAH_PLACEMENT") return ex.word_unvowelled as string | undefined;
  if (t === "IDENTIFY_ROOT") return (ex.word as any)?.ar as string | undefined;
  if (t === "CONVERSATION_BUILDER") return (ex.prompt_line as any)?.ar as string | undefined;
  return undefined;
}

function exAudioText(ex: RawEx): string | undefined {
  // MATCH_AYAH contains Quran fragments. Until an exact human recording is
  // attached, show the text without synthesizing Quran recitation.
  if (exType(ex) === "MATCH_AYAH") return undefined;
  return exArabicText(ex);
}

function exOptions(ex: RawEx, language: LessonLanguage, t: TranslateFn): string[] {
  const type = exType(ex);
  if (type === "TAP_TRANSLATION") {
    const opts = ex.options as Array<any> | undefined;
    if ((ex.direction as string | undefined) === "en_to_ar") {
      return opts ? opts.map((o) => o.ar as string) : [];
    }
    return opts ? opts.map((o) => localizedText(o, language) ?? "") : [];
  }
  if (type === "TRUE_FALSE") return [t("common.true"), t("common.false")];
  if (type === "FILL_BLANK") {
    const opts = ex.options as Array<any> | undefined;
    return opts ? opts.map((o) => o.ar as string) : [];
  }
  if (type === "BUILD_SENTENCE") {
    const tiles = ex.tiles as Array<any> | undefined;
    return tiles ? tiles.map((tile) => tile.ar as string) : [];
  }
  if (type === "MATCHING") {
    const right = ex.right_column as Array<any> | undefined;
    return right ? right.map((item) => localizedText(item, language) ?? "") : [];
  }
  if (type === "MATCH_AYAH") {
    const opts = ex.options as Array<any> | undefined;
    return opts ? opts.map((o) => localizedText(o, language) ?? "") : [];
  }
  if (type === "AUDIO_RECOGNITION") {
    const opts = ex.options as Array<any> | undefined;
    return opts ? opts.map((o) => localizedText(o, language) ?? "") : [];
  }
  if (type === "WORD_ORDER") {
    const tiles = ex.tiles as Array<any> | undefined;
    return tiles ? tiles.map((tile) => tile.ar as string) : [];
  }
  if (type === "TRANSLATE_TO_ARABIC") {
    const answers = ex.acceptable_answers as Array<any> | undefined;
    return answers ? answers.map((answer) => answer.ar as string) : [];
  }
  if (type === "IDENTIFY_ROOT") {
    return (ex.options as string[] | undefined) ?? [];
  }
  if (type === "CONVERSATION_BUILDER") {
    // Schema v1.0: PICK offers Arabic reply lines, BUILD offers tiles.
    const source = (ex.response_mode as string | undefined) === "BUILD" ? ex.tiles : ex.options;
    const items = source as Array<any> | undefined;
    return items ? items.map((item) => item.ar as string) : [];
  }
  return [];
}

function exCorrectAnswer(ex: RawEx, language: LessonLanguage, t: TranslateFn): string {
  const type = exType(ex);
  if (type === "TAP_TRANSLATION") {
    const opts = ex.options as Array<any> | undefined;
    const idx = ex.correct_index as number | undefined;
    if (opts && idx !== undefined) {
      if ((ex.direction as string | undefined) === "en_to_ar") return opts[idx].ar as string;
      return localizedText(opts[idx], language) ?? "";
    }
    return "";
  }
  if (type === "TRUE_FALSE") {
    return (ex.correct_answer as boolean | undefined) ? t("common.true") : t("common.false");
  }
  if (type === "FILL_BLANK") return (ex.correct_answer as any)?.ar as string ?? "";
  if (type === "BUILD_SENTENCE") {
    const tiles = ex.tiles as Array<any> | undefined;
    const order = ex.correct_order as number[] | undefined;
    if (tiles && order) return order.map((i) => tiles[i].ar as string).join(" ");
    return "";
  }
  if (type === "MATCH_AYAH") {
    const opts = ex.options as Array<any> | undefined;
    const idx = ex.correct_index as number | undefined;
    if (opts && idx !== undefined) return localizedText(opts[idx], language) ?? "";
    return "";
  }
  if (type === "AUDIO_RECOGNITION") {
    const opts = ex.options as Array<any> | undefined;
    const idx = ex.correct_index as number | undefined;
    if (opts && idx !== undefined) return localizedText(opts[idx], language) ?? "";
    return "";
  }
  if (type === "WRITE_ARABIC") return (ex.correct_answer as any)?.ar as string ?? "";
  if (type === "HARAKAH_PLACEMENT") return ex.correct_vowelled as string ?? "";
  if (type === "WORD_ORDER") {
    const tiles = ex.tiles as Array<any> | undefined;
    const order = ex.correct_order as number[] | undefined;
    if (tiles && order) return order.map((i) => tiles[i].ar as string).join(" ");
    return "";
  }
  if (type === "TRANSLATE_TO_ARABIC") {
    const answers = ex.acceptable_answers as Array<any> | undefined;
    const idx = ex.correct_index as number | undefined;
    if (answers && idx !== undefined) return answers[idx].ar as string;
    return "";
  }
  if (type === "IDENTIFY_ROOT") {
    const opts = ex.options as string[] | undefined;
    const idx = ex.correct_index as number | undefined;
    if (opts && idx !== undefined) return opts[idx];
    return "";
  }
  if (type === "CONVERSATION_BUILDER") {
    if ((ex.response_mode as string | undefined) === "BUILD") {
      const tiles = ex.tiles as Array<any> | undefined;
      const order = ex.correct_order as number[] | undefined;
      if (tiles && order) return order.map((i) => tiles[i].ar as string).join(" ");
      return "";
    }
    const opts = ex.options as Array<any> | undefined;
    const idx = ex.correct_option_index as number | undefined;
    if (opts && idx !== undefined) return opts[idx]?.ar as string ?? "";
    return "";
  }
  return "";
}

function exPairs(ex: RawEx, language: LessonLanguage): MatchingPair[] {
  const left = ex.left_column as Array<any> | undefined;
  const right = ex.right_column as Array<any> | undefined;
  const pairs = ex.correct_pairs as Array<[number, number]> | undefined;
  if (left && right && pairs) {
    return pairs.map(([l, r]) => ({ left: left[l].ar as string, right: localizedText(right[r], language) ?? "" }));
  }
  return [];
}

function exParseTokens(ex: RawEx, language: LessonLanguage, t: TranslateFn): ParseToken[] {
  const words = ex.words as Array<any> | undefined;
  const roles = ex.correct_roles as string[] | undefined;
  if (!words || !roles) return [];
  return words.map((word, index) => ({
    word: word.ar as string,
    label: roleLabel(roles[index], t),
    gloss: localizedText(word, language),
  }));
}

/** Deterministic shuffle (same order on every render of one exercise) that
 *  never returns the authored order when another order exists — most fixtures
 *  list meanings in the same order as the words. */
function shuffleStable<T>(items: T[], seed: string): T[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    hash ^= hash >>> 16;
    return (hash >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  if (result.length > 1 && result.every((item, index) => item === items[index])) result.push(result.shift() as T);
  return result;
}

function exLabels(ex: RawEx, t: TranslateFn): string[] {
  return ((ex.available_roles as string[] | undefined) ?? []).map((role) => roleLabel(role, t));
}

// ---------------------------------------------------------------------------
// Pure utility helpers
// ---------------------------------------------------------------------------
const ANSWER_DELAY_MS = 1800;
// Hook, discover, practice, reveal, close: the step dots in the Focus bar.
const LESSON_BEATS = 5;

function resolveDiscoverImage(url?: string) {
  return url?.startsWith("/") ? `${API_BASE_URL}${url}` : url;
}

function splitWords(value?: string) {
  return value?.trim().split(/\s+/).filter(Boolean) ?? [];
}

// One answer slot per keyed tile. A tile may hold a phrase ("إِلَى الْبَيْتِ"),
// so counting the words of the joined answer would leave Check unreachable.
function answerSlotCount(ex: RawEx | undefined, correctAnswer: string) {
  const order = ex?.correct_order as number[] | undefined;
  return Array.isArray(order) && order.length > 0 ? order.length : splitWords(correctAnswer).length;
}

// A FILL_BLANK in TYPE mode (or authored without tap options) is answered by
// typing, not by an option grid that would render empty.
function isTypedFillBlank(ex: RawEx | undefined) {
  if (!ex || exType(ex) !== "FILL_BLANK") return false;
  const options = ex.options as unknown[] | undefined;
  return ex.mode === "TYPE" || !options || options.length === 0;
}

// Exercises that are answered by building or typing something, then "Check".
const CHECKED_TYPES = ["WRITE_ARABIC", "HARAKAH_PLACEMENT", "WORD_ORDER", "BUILD_SENTENCE", "MATCHING", "GRAMMAR_PARSE"];

/** True when tapping an option is the answer, so there is no Check button. */
function answersOnTap(ex: RawEx | undefined) {
  if (!ex || CHECKED_TYPES.includes(exType(ex)) || isTypedFillBlank(ex)) return false;
  return !(exType(ex) === "CONVERSATION_BUILDER" && ex.response_mode === "BUILD");
}

// A matching choice is stored as "<position>␟<text>" so a category label that
// appears on several cards ("nominal", "verbal") can be paired more than once.
const MATCH_CHOICE_SEPARATOR = "␟";

function matchChoiceKey(index: number, text: string) {
  return `${index}${MATCH_CHOICE_SEPARATOR}${text}`;
}

function matchChoiceText(value?: string | null) {
  if (!value) return value;
  const separator = value.indexOf(MATCH_CHOICE_SEPARATOR);
  return separator >= 0 ? value.slice(separator + 1) : value;
}

function containsArabic(value?: string | null) {
  return Boolean(value && /[؀-ۿ]/.test(value));
}

// Arabic-only text (no Latin letters) gets the Arabic font and right-to-left
// layout. Prose that merely *contains* Arabic ("هَذَا means 'this'") is
// English and must stay left-to-right, or Android's first-strong heuristic
// lays the whole paragraph out backwards.
function isArabicOnly(value?: string | null) {
  return containsArabic(value) && !/[A-Za-z]/.test(value ?? "");
}

function normalizeAnswer(value?: string | null) {
  return value?.normalize("NFKD").replace(/[ً-ٰٟ]/g, "").replace(/\s+/g, " ").trim() ?? "";
}

function normalizeArabicAnswer(value?: string | null) {
  return normalizeAnswer(value).replace(/[أإآٱ]/g, "ا");
}

// HARAKAH_PLACEMENT grades the vowel marks themselves, so they must survive.
// NFC puts stacked marks (shadda + fatha) in one canonical order however they
// were typed; tatweel is dropped because it carries no meaning.
function normalizeVowelledAnswer(value?: string | null) {
  return value?.normalize("NFC").replace(/ـ/g, "").replace(/\s+/g, " ").trim() ?? "";
}

function getSelectedText(selectedAnswer: SelectedAnswer) {
  if (selectedAnswer && !Array.isArray(selectedAnswer) && typeof selectedAnswer === "object") {
    return Object.values(selectedAnswer).join(" ");
  }
  return Array.isArray(selectedAnswer) ? selectedAnswer.join(" ") : selectedAnswer;
}

function isAnswerCorrect(ex: RawEx | undefined, selectedAnswer: SelectedAnswer, language: LessonLanguage, t: TranslateFn): boolean {
  if (!ex) return false;

  if (exType(ex) === "MATCHING") {
    if (!selectedAnswer || Array.isArray(selectedAnswer) || typeof selectedAnswer !== "object") return false;
    return exPairs(ex, language).every((pair) => normalizeAnswer(matchChoiceText(selectedAnswer[pair.left])) === normalizeAnswer(pair.right));
  }

  if (exType(ex) === "GRAMMAR_PARSE") {
    if (!selectedAnswer || Array.isArray(selectedAnswer) || typeof selectedAnswer !== "object") return false;
    return exParseTokens(ex, language, t).every((token) => normalizeAnswer(selectedAnswer[token.word]) === normalizeAnswer(token.label));
  }

  if (exType(ex) === "HARAKAH_PLACEMENT") {
    const selText = getSelectedText(selectedAnswer) ?? "";
    return normalizeVowelledAnswer(selText) === normalizeVowelledAnswer(exCorrectAnswer(ex, language, t));
  }

  if (exType(ex) === "WRITE_ARABIC" || isTypedFillBlank(ex)) {
    const selText = getSelectedText(selectedAnswer) ?? "";
    const correct = exCorrectAnswer(ex, language, t);
    return normalizeArabicAnswer(selText) === normalizeArabicAnswer(correct);
  }

  if (exType(ex) === "TRANSLATE_TO_ARABIC") {
    const answers = ex.acceptable_answers as Array<any> | undefined;
    const selText = getSelectedText(selectedAnswer) ?? "";
    return answers?.some((answer) => normalizeArabicAnswer(answer.ar as string) === normalizeArabicAnswer(selText)) ?? false;
  }

  const correct = exCorrectAnswer(ex, language, t);
  const selText = getSelectedText(selectedAnswer) ?? "";
  if (containsArabic(selText) || containsArabic(correct)) return selText === correct;
  return normalizeAnswer(selText) === normalizeAnswer(correct);
}

function getCorrectAnswerDisplay(ex: RawEx | undefined, language: LessonLanguage, t: TranslateFn): string {
  if (!ex) return "";
  // One pair per line: joined on one line, Arabic and English runs interleave.
  if (exType(ex) === "MATCHING") return exPairs(ex, language).map((pair) => `${pair.left} = ${pair.right}`).join("\n");
  if (exType(ex) === "GRAMMAR_PARSE") return exParseTokens(ex, language, t).map((token) => `${token.word} = ${token.label}`).join("\n");
  return exCorrectAnswer(ex, language, t);
}

function renderMaybeArabic(value: string, arabicStyle: TextStyle = styles.optionArabicText, textStyle: TextStyle = styles.optionText) {
  if (isArabicOnly(value)) {
    return <ArabicText size="sm" style={arabicStyle}>{value}</ArabicText>;
  }
  return <Text style={textStyle}>{withDirectionMark(value, "en")}</Text>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function LessonPlayScreen() {
  return <LessonPlayer />;
}

export function LessonPlayer({ preview }: { preview?: LessonPreview }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useTranslationLanguage();
  const t = useT();
  const uiLanguage = useLanguage();
  const params = useLocalSearchParams<{ lessonId: string }>();
  const lessonId = preview ? preview.lesson.id : params.lessonId;
  const signedInUserId = useAuthStore((state) => state.user?.id);
  // Without a user id the player writes no checkpoint for this lesson.
  const userId = preview ? undefined : signedInUserId;
  const track = preview ? noAnalytics : sendAnalyticsEvent;
  const [lesson, setLesson] = useState<RawLesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentBeat, setCurrentBeat] = useState(1);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0);
  const resumed = useRef(false);
  const [selectedAnswer, setSelectedAnswer] = useState<SelectedAnswer>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completionResult, setCompletionResult] = useState<CompletionResult | null>(null);
  const [failResult, setFailResult] = useState<FailResult | null>(null);
  const [closeStep, setCloseStep] = useState(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [matchActive, setMatchActive] = useState<{ side: "left" | "right"; value: string } | null>(null);
  // The feedback panel floats over the bottom of the exercise; scrolling
  // exercises pad by its height so the last card can be scrolled clear of it.
  const [feedbackHeight, setFeedbackHeight] = useState(0);

  // WRITE_ARABIC hint state
  const [writeHintShown, setWriteHintShown] = useState(false);

  // SHADOW_REPEAT / SPOKEN_PHRASES tracking
  const phrasesCompletedRef = useRef(0);
  const completionFiredRef = useRef(false);
  // One boolean per answered scored exercise (SHADOW_REPEAT excluded — it has
  // no right/wrong answer). Sent to /complete so the server computes pass/fail.
  const exerciseResultsRef = useRef<boolean[]>([]);
  // The exercises answered wrongly in this attempt, listed on the retry screen.
  const missedExercisesRef = useRef<RawEx[]>([]);
  const [spPhraseIdx, setSpPhraseIdx] = useState(0);
  const [spPhraseStep, setSpPhraseStep] = useState<"intro" | "shadow" | "recognition" | "phraseComplete">("intro");
  const [spRecognitionAnswer, setSpRecognitionAnswer] = useState<string | null>(null);
  const [spRecognitionAnswered, setSpRecognitionAnswered] = useState(false);
  const [spRecognitionResult, setSpRecognitionResult] = useState<"correct" | "wrong">("correct");

  // Shorthand content accessor — avoids casting everywhere
  const c = (lesson?.content ?? {}) as Record<string, any>;
  // A Conversation Lab is a SPOKEN_PHRASES lesson with a spoken_phrases.lab
  // block. It keeps the five beats: 1 scene, 2 listen + phrases, 3 scored
  // practice (the shared exercise renderer), 4 speak + mission, 5 close.
  const lab = getConversationLab(c);
  // Memoized so the prefetch effects below keep a stable dependency; rebuilding
  // these arrays each render made the warm-up re-fire on every state change.
  const discoverCards = useMemo(
    () => (c.discover_cards ?? []) as Array<Record<string, any>>,
    [lesson],
  );
  const exercises = useMemo(() => (c.exercises ?? []) as Array<RawEx>, [lesson]);
  const currentExercise = exercises[currentExerciseIndex];

  const hasLab = Boolean(lab);
  // Wait for checkpoint resolution. A resumed session never displays the hook.
  useEffect(() => {
    if (!lesson || !lessonId || loading || preview) return;
    const practice = currentBeat === 3 && (lesson.template !== "SPOKEN_PHRASES" || hasLab);
    track("lesson_step_viewed", {
      lesson_id: lessonId, lesson_type: lesson.template, beat: currentBeat,
      card_index: currentCardIndex, exercise_index: currentExerciseIndex,
      discover_count: discoverCards.length, resumed: resumed.current,
      first_question_visible: practice && currentExerciseIndex === 0 && !!currentExercise,
      step_schema_version: 2,
    });
  }, [lesson, lessonId, loading, preview, currentBeat, currentCardIndex, currentExerciseIndex,
    currentExercise, discoverCards.length, hasLab, track]);
  const selectedText  = getSelectedText(selectedAnswer);
  const answeredCorrectly = isAnswered && isAnswerCorrect(currentExercise, selectedAnswer, language, t);
  const answerMotion = useAnswerMotion(isAnswered ? (answeredCorrectly ? "correct" : "wrong") : null);
  const spAnswerMotion = useAnswerMotion(spRecognitionAnswered ? spRecognitionResult : null);
  const { width: windowWidth } = useWindowDimensions();
  const dialog = useWebDialog();
  // The player is a Focus page (design system › Web layout): no sidebar, the
  // content centred at the reading width from the tablet breakpoint.
  const focusWeb = webShellMode(windowWidth) !== "phone";
  const focusStyle = useWebPageStyle("focus");
  const screenPadding = focusWeb
    ? { ...focusStyle, paddingTop: insets.top + 16 }
    : { paddingTop: insets.top + 16 };

  // Start warming every Discovery card as soon as the lesson loads (while the
  // learner is still on the hook screen). Cards without an explicit CDN URL
  // resolve only through the prebuilt R2 text catalogue.
  //
  // Card 1 is fetched to completion before the rest start. Firing all of them
  // at once split the connection every way at the one moment that matters: the
  // hook screen is a single tap, so the learner reaches card 1 about a second
  // in, and card 1's image was queued behind cards they would not see for
  // another half-minute. Ordering it first is what keeps the first card from
  // arriving late; the others have the whole Discovery beat to catch up.
  useEffect(() => {
    if (!lesson || discoverCards.length === 0) return;
    let cancelled = false;

    function warmCard(card: Record<string, any>) {
      const { imageUrl, audioUrl, arabicText, transliteration } = discoverCardPrefetchFields(card, language);
      const image = imageUrl ? Image.prefetch(imageUrl).catch(() => undefined) : Promise.resolve();
      if (audioUrl && arabicText) {
        prefetchRemoteAudio(audioUrl, transliteration ?? arabicText, "lessons")
          .catch(() => prefetchCatalogAudio([{
            text: arabicText,
            cacheKey: transliteration ?? arabicText,
            category: "lessons",
          }]))
          .catch(() => undefined);
      } else if (arabicText) {
        prefetchCatalogAudio([{ text: arabicText, cacheKey: transliteration ?? arabicText, category: "lessons" }]).catch(() => undefined);
      }
      return image;
    }

    void (async () => {
      const [firstCard, ...restCards] = discoverCards;
      await warmCard(firstCard);
      if (cancelled) return;
      for (const upcomingCard of restCards) warmCard(upcomingCard);
    })();

    return () => { cancelled = true; };
  }, [discoverCards, language, lesson]);

  // Exercises autoplay their Arabic on mount. Warm their prebuilt catalogue
  // assets so playback is ready; cache keys must match
  // the ones renderPractice passes to PlayButton or the warm-up is wasted.
  useEffect(() => {
    if (!lesson || exercises.length === 0) return;
    const requests = exercises
      .map((exercise, index) => ({ text: exAudioText(exercise), index }))
      .filter((entry): entry is { text: string; index: number } => Boolean(entry.text))
      .map(({ text, index }) => ({
        text,
        cacheKey: `${lessonId}-ex${index}`,
        category: "lessons" as const,
      }));
    if (requests.length === 0) return;
    prefetchCatalogAudio(requests).catch(() => undefined);
  }, [exercises, lesson, lessonId]);

  // Studio sends every edit as a new lesson object; the learner's place in the
  // lesson stays put unless the screen they were on no longer exists.
  const previewLesson = preview?.lesson;
  const previewJump = preview?.jump;
  const onPreviewPosition = preview?.onPosition;
  useEffect(() => {
    if (!previewLesson) return;
    const content = (previewLesson.content ?? {}) as Record<string, any>;
    setLesson(previewLesson);
    setLoading(false);
    setCurrentCardIndex((i) => Math.min(i, Math.max(0, (content.discover_cards?.length ?? 1) - 1)));
    setCurrentExerciseIndex((i) => Math.min(i, Math.max(0, (content.exercises?.length ?? 1) - 1)));
  }, [previewLesson]);

  useEffect(() => {
    if (!previewJump) return;
    setCurrentBeat(previewJump.beat);
    setCurrentCardIndex(previewJump.cardIndex);
    setCurrentExerciseIndex(previewJump.exerciseIndex);
    setCloseStep(previewJump.closeStep);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setWriteHintShown(false);
    setMatchActive(null);
    setSpPhraseIdx(0);
    setSpPhraseStep("intro");
    setSpRecognitionAnswer(null);
    setSpRecognitionAnswered(false);
  }, [previewJump]);

  useEffect(() => {
    onPreviewPosition?.({ beat: currentBeat, cardIndex: currentCardIndex, exerciseIndex: currentExerciseIndex, closeStep });
  }, [onPreviewPosition, currentBeat, currentCardIndex, currentExerciseIndex, closeStep]);

  useEffect(() => {
    if (preview) return;
    async function loadLesson() {
      if (!lessonId) { setError(t("player.invalidLesson")); setLoading(false); return; }
      try {
        const response = await api.get(`/api/lessons/${lessonId}`);
        const raw = response.data.data.lesson as RawLesson;
        if (raw.isChapterTest || (raw.content?.assessment as { type?: string } | undefined)?.type === "CHAPTER_TEST") {
          router.replace(`/chapter-test/${lessonId}`);
          return;
        }
        setLesson(raw);
        trackLessonStarted(lessonId, raw.template);
        const savedCheckpoint = userId ? await AsyncStorage.getItem(lessonCheckpointKey(userId, lessonId)).catch(() => null) : null;
        const checkpointBeat = savedCheckpoint ? parseInt(savedCheckpoint, 10) : NaN;
        resumed.current = checkpointBeat >= CHECKPOINT_MIN_BEAT && checkpointBeat <= CHECKPOINT_MAX_BEAT;
        if (resumed.current) {
          setCurrentBeat(checkpointBeat);
        }
      } catch (loadError) {
        if (isSubscriptionRequiredError(loadError)) {
          router.replace(await subscriptionRequiredRoute("lesson"));
          return;
        }
        track("lesson_load_failed", { lesson_id: lessonId, error_code: analyticsErrorCode(loadError) });
        setError(t("player.loadError"));
      } finally {
        setLoading(false);
      }
    }
    void loadLesson();
  }, [lessonId, userId, router, t]);

  useEffect(() => {
    if (preview) {
      // The close screens need a result; a preview never calls the server.
      if (currentBeat === 5) {
        setCompletionResult({
          xpEarned: lesson?.xpReward ?? 10,
          chapterBonusXp: 0,
          chapterJustCompleted: false,
          nextChapterId: null,
          totalXp: 0,
          currentStreak: 0,
          streakCelebration: false,
          newAchievements: [],
          dailyGoalMet: false,
        });
      }
      return;
    }
    async function finishLesson() {
      if (!lessonId || currentBeat !== 5 || completionFiredRef.current) return;
      completionFiredRef.current = true;
      setSubmitting(true);
      setError(null);
      try {
        const response = await api.post(`/api/lessons/${lessonId}/complete`, {
          exerciseResults: exerciseResultsRef.current,
          phrasesCompleted: phrasesCompletedRef.current,
        });
        const data = response.data.data;
        if (data.passed === false) {
          setFailResult({ correctCount: data.correctCount, totalScored: data.totalScored, requiredCorrect: data.requiredCorrect });
          return;
        }
        const achievements = Array.isArray(data.newAchievements) ? data.newAchievements : [];
        const dailyGoalMet = data.dailyGoalMet ?? (data.lessonsCompletedToday > 0 || data.dailyGoalXp > 0);
        setCompletionResult({
          xpEarned: data.xpEarned,
          chapterBonusXp: data.chapterBonusXp ?? 0,
          chapterJustCompleted: Boolean(data.chapterJustCompleted),
          nextChapterId: data.nextChapterId ?? null,
          totalXp: data.totalXp,
          currentStreak: data.currentStreak,
          streakCelebration: Boolean(data.streakCelebration),
          lessonsCompletedToday: typeof data.lessonsCompletedToday === "number" ? data.lessonsCompletedToday : undefined,
          newAchievements: achievements,
          dailyGoalMet,
        });
        // Finishing a chapter is the clearest signal that the next one is
        // coming, and the learner is parked on the results screen while it
        // downloads. Silent and WiFi-only; failure just means the next chapter
        // warms when they open the Learn tab instead.
        if (data.chapterJustCompleted && data.nextChapterId) {
          void prefetchChapter(data.nextChapterId as string);
        }
        trackLessonCompleted({ lessonId, lessonType: lesson?.template, xpEarned: data.xpEarned, currentStreak: data.currentStreak, dailyGoalMet, firstCompletion: data.firstCompletion, dailyGoalXp: data.dailyGoalXp });
        // The first finished lesson is when the reminder prompt is shown;
        // afterwards this renews the week of reminders and skips tonight's
        // once the daily goal is met.
        enableReminders({ ask: true, goalMet: dailyGoalMet }).catch(() => {});
        for (const achievement of achievements as { key: string; title: string; xpReward: number }[]) {
          fireMilestoneNotification(achievement.title).catch(() => {});
          trackMilestoneUnlocked(achievement.key ?? "", achievement.title, achievement.xpReward ?? 0);
        }
      } catch (err: any) {
        // Only a real lock says "locked"; a Vercel checkpoint page is also a 403.
        const code = err.response?.data?.code;
        if (code === "chapter_locked" || code === "chapter_test_locked") {
          setError(t("player.lessonLocked"));
        } else {
          setError(t("player.completeError"));
        }
      } finally {
        setSubmitting(false);
      }
    }
    void finishLesson();
  }, [currentBeat, lessonId, lesson?.template, t]);

  // ---- Discover: swipe between cards, close to leave the lesson ----
  // The gesture is horizontal-only and never exits: swiping right on the first
  // card rubber-bands. Leaving is always the explicit close button, which
  // confirms first because mid-lesson progress is not persisted.
  const swipeX = useRef(new Animated.Value(0)).current;
  const cardIndexRef = useRef(0);
  const discoverCountRef = useRef(0);
  cardIndexRef.current = currentCardIndex;
  discoverCountRef.current = discoverCards.length;

  const discoverPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_e, g) => {
          const idx = cardIndexRef.current;
          const atStart = idx === 0 && g.dx > 0;
          const atEnd = idx >= discoverCountRef.current - 1 && g.dx < 0;
          swipeX.setValue(atStart || atEnd ? g.dx * SWIPE_EDGE_RESISTANCE : g.dx);
        },
        onPanResponderRelease: (_e, g) => {
          const idx = cardIndexRef.current;
          const forward = g.dx < 0;
          const canGo = forward ? idx < discoverCountRef.current - 1 : idx > 0;
          const committed =
            Math.abs(g.dx) > windowWidth * SWIPE_COMMIT_RATIO ||
            Math.abs(g.vx) > SWIPE_COMMIT_VELOCITY;

          if (committed && canGo) {
            Animated.timing(swipeX, {
              toValue: forward ? -windowWidth : windowWidth,
              duration: Animation.fast,
              useNativeDriver: true,
            }).start(() => {
              setCurrentCardIndex((i) => (forward ? i + 1 : i - 1));
              // Drop the incoming card in on the far side, then settle it.
              swipeX.setValue(forward ? windowWidth : -windowWidth);
              Animated.timing(swipeX, {
                toValue: 0,
                duration: Animation.fast,
                useNativeDriver: true,
              }).start();
            });
            return;
          }
          Animated.spring(swipeX, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeX, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
      }),
    [swipeX, windowWidth],
  );

  // Hardware back inside the lesson-complete steps returns to the previous step.
  useEffect(() => {
    if (Platform.OS !== "android" || currentBeat !== 5 || closeStep === 0) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setCloseStep((step) => Math.max(0, step - 1));
      return true;
    });
    return () => sub.remove();
  }, [currentBeat, closeStep]);

  // Hardware back on Discover and Practice must agree with the close button —
  // otherwise one exits silently and the other asks.
  useEffect(() => {
    const guarded = currentBeat === 2 || currentBeat === 3 || (Boolean(lab) && currentBeat === 4);
    if (Platform.OS !== "android" || !guarded) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      requestExit();
      return true;
    });
    return () => sub.remove();
  }, [currentBeat, lab, lesson]);

  // Past the learning cards the place is already saved, so X leaves at once and
  // the chapter page says so; before that the learner is warned first.
  function requestExit() {
    if (currentBeat >= CHECKPOINT_MIN_BEAT && currentBeat <= CHECKPOINT_MAX_BEAT) {
      leaveLesson(true);
      return;
    }
    setShowExitConfirm(true);
  }

  function leaveLesson(saved: boolean) {
    if (preview) {
      setShowExitConfirm(false);
      setCurrentBeat(1);
      setCloseStep(0);
      return;
    }
    if (!completionResult) track("lesson_exited", {
      lesson_id: lessonId, lesson_type: lesson?.template, beat: currentBeat,
      card_index: currentCardIndex, exercise_index: currentExerciseIndex,
      answered_count: exerciseResultsRef.current.length, checkpoint_saved: saved,
      resumed: resumed.current,
    });
    setShowExitConfirm(false);
    const chapterId = lesson?.chapterId;
    if (!chapterId) {
      router.replace("/(app)/(tabs)");
      return;
    }
    router.dismissTo({
      pathname: "/lessons/[chapterId]",
      params: saved ? { chapterId, savedLesson: lessonId } : { chapterId },
    });
  }

  function goToBeat(beat: number) {
    setCurrentBeat(beat);
    setSelectedAnswer(null);
    setIsAnswered(false);
    if (!lessonId || !userId) return;
    if (beat >= CHECKPOINT_MIN_BEAT && beat <= CHECKPOINT_MAX_BEAT) {
      AsyncStorage.setItem(lessonCheckpointKey(userId, lessonId), String(beat)).catch(() => {});
    } else if (beat > CHECKPOINT_MAX_BEAT) {
      // Lesson completed — nothing left to resume into.
      AsyncStorage.removeItem(lessonCheckpointKey(userId, lessonId)).catch(() => {});
    }
  }

  function goToNextExercise() {
    // The Quran connection now lives on the completion screen, so a lesson goes
    // straight from its last exercise to beat 5. Labs keep beat 4 (speak).
    if (currentExerciseIndex >= exercises.length - 1) { goToBeat(lab ? 4 : 5); return; }
    setCurrentExerciseIndex((i) => i + 1);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setWriteHintShown(false);
    setMatchActive(null);
  }

  function answerExercise(answer: SelectedAnswer) {
    if (isAnswered) return;
    setSelectedAnswer(answer);
    setIsAnswered(true);
    const correct = isAnswerCorrect(currentExercise, answer, language, t);
    track("answer_submitted", {
      lesson_id: lessonId, lesson_type: lesson?.template, exercise_index: currentExerciseIndex,
      is_correct: correct, resumed: resumed.current,
    });
    exerciseResultsRef.current.push(correct);
    if (!correct && currentExercise) missedExercisesRef.current.push(currentExercise);
  }

  function checkBuildSentence() {
    if (!Array.isArray(selectedAnswer)) return;
    answerExercise(selectedAnswer);
  }

  function addBuildTile(option: string) {
    if (isAnswered) return;
    setSelectedAnswer((current) => {
      const tiles = Array.isArray(current) ? current : [];
      const expected = answerSlotCount(currentExercise, exCorrectAnswer(currentExercise, language, t));
      if (tiles.length >= expected) return tiles;
      return [...tiles, option];
    });
  }

  function removeBuildTile(index: number) {
    if (isAnswered) return;
    setSelectedAnswer((current) => {
      if (!Array.isArray(current)) return current;
      return current.filter((_, i) => i !== index);
    });
  }

  function isCorrectOption(option: string) {
    const correct = exCorrectAnswer(currentExercise, language, t);
    return containsArabic(option) || containsArabic(correct)
      ? option === correct
      : normalizeAnswer(option) === normalizeAnswer(correct);
  }

  function renderOptionLabel(option: string, tone: AnswerTone) {
    if (tone === "correct") return renderMaybeArabic(option, styles.optionArabicTextCorrect, styles.optionTextCorrect);
    if (tone === "wrong") return renderMaybeArabic(option, styles.optionArabicTextWrong, styles.optionTextWrong);
    return renderMaybeArabic(option);
  }

  function updateMappedAnswer(key: string, value: string) {
    if (isAnswered) return;
    setSelectedAnswer((current) => ({
      ...(!Array.isArray(current) && current && typeof current === "object" ? current : {}),
      [key]: value,
    }));
  }

  // ---- Feedback bar ----

  function renderFeedback() {
    if (!isAnswered || !currentExercise) return null;
    const wrongExpl = exWrongExpl(currentExercise, language);
    const arabicForDisplay = exArabicText(currentExercise) ?? exCorrectAnswer(currentExercise, language, t);
    return (
      <AnswerRise
        motion={answerMotion}
        part="panel"
        onHeight={setFeedbackHeight}
        style={[styles.feedbackBar, answeredCorrectly ? styles.feedbackCorrect : styles.feedbackWrong]}
      >
        <AnswerContours correct={answeredCorrectly} />
        {answeredCorrectly ? (
          <AnswerRise motion={answerMotion} part="panelBody">
            <ArabicText size="sm" style={styles.feedbackArabic}>بارك الله فيك</ArabicText>
            <Text style={styles.feedbackExplanation}>{t("player.feedback.correct")}</Text>
          </AnswerRise>
        ) : (
          <>
            <Text style={styles.feedbackWrongTitle}>{t("player.feedback.almost")}</Text>
            {wrongExpl ? <Text style={[styles.feedbackExplanation, language === "ur" && styles.feedbackExplanationUrdu, styles.feedbackWrongExplanation]}>{withDirectionMark(wrongExpl, language)}</Text> : null}
            {containsArabic(arabicForDisplay) ? (
              <ArabicText size="sm" style={styles.feedbackCorrectAnswerArabic}>{getCorrectAnswerDisplay(currentExercise, language, t)}</ArabicText>
            ) : (
              <Text style={styles.feedbackCorrectAnswerText}>{getCorrectAnswerDisplay(currentExercise, language, t)}</Text>
            )}
          </>
        )}
      </AnswerRise>
    );
  }

  // ---- Progress bar ----

  function renderProgressBar() {
    return (
      <View style={styles.progressTrack}>
        {exercises.map((ex, index) => (
          <View
            key={`ex-${index}`}
            style={[styles.progressSegment, index < currentExerciseIndex ? styles.progressSegmentFilled : styles.progressSegmentEmpty]}
          >
            {isAnswered && index === currentExerciseIndex ? <AnswerProgressFill motion={answerMotion} color={WarshPalette.sage} /> : null}
          </View>
        ))}
      </View>
    );
  }

  // ---- Option grid (TAP_TRANSLATION, TRUE_FALSE) ----

  function renderOptionGrid() {
    const options = exOptions(currentExercise ?? {}, language, t);
    return (
      <AnswerOptions
        key={currentExerciseIndex}
        options={options}
        chosen={selectedText ?? ""}
        isCorrect={isCorrectOption}
        motion={answerMotion}
        onAnswer={answerExercise}
        renderLabel={renderOptionLabel}
      />
    );
  }

  // ---- WRITE_ARABIC ----

  function renderWriteArabic() {
    const correctAr = (currentExercise?.correct_answer as any)?.ar as string | undefined;
    const hintAvailable = (currentExercise?.hint_available as boolean | undefined) ?? false;
    const firstLetter = correctAr?.[0];
    const typedValue = typeof selectedAnswer === "string" ? selectedAnswer : "";
    const hasInput = typedValue.trim().length > 0;

    return (
      <>
        <View style={styles.writeArabicContainer}>
          <TextInput
            value={typedValue}
            onChangeText={(text) => { if (!isAnswered) setSelectedAnswer(text); }}
            placeholder={t("player.writePlaceholder")}
            placeholderTextColor={WarshPalette.subtleBrown}
            style={styles.writeArabicInput}
            autoCorrect={false}
            autoCapitalize="none"
            editable={!isAnswered}
            textAlign="right"
          />
          {hintAvailable && !writeHintShown && !isAnswered ? (
            <Pressable onPress={() => { setWriteHintShown(true); track("hint_opened", { lesson_id: lessonId, exercise_index: currentExerciseIndex }); }} style={styles.hintButton} hitSlop={8}>
              <Text style={styles.hintButtonText}>{t("player.showHint")}</Text>
            </Pressable>
          ) : null}
          {writeHintShown && firstLetter ? (
            <Text style={styles.hintRevealText}>{t("player.startsWith")} <Text style={styles.hintRevealLetter}>{firstLetter}</Text></Text>
          ) : null}
        </View>
        {!isAnswered ? (
          <BrandButton
            title={t("common.check")}
            onPress={() => { if (hasInput) answerExercise(typedValue.trim()); }}
            disabled={!hasInput}
            style={styles.bottomButton}
          />
        ) : null}
      </>
    );
  }

  // ---- HARAKAH_PLACEMENT ----

  function renderHarakahPlacement() {
    const hint = localizedText(currentExercise?.hint, language);
    const typedValue = typeof selectedAnswer === "string" ? selectedAnswer : "";
    const hasInput = typedValue.trim().length > 0;

    return (
      <>
        <View style={styles.writeArabicContainer}>
          {hint ? <Text style={styles.harakahHintText}>{hint}</Text> : null}
          <TextInput
            value={typedValue}
            onChangeText={(text) => { if (!isAnswered) setSelectedAnswer(text); }}
            placeholder={t("player.harakahPlaceholder")}
            placeholderTextColor={WarshPalette.subtleBrown}
            style={[styles.writeArabicInput, styles.harakahInput]}
            autoCorrect={false}
            autoCapitalize="none"
            editable={!isAnswered}
            textAlign="right"
          />
        </View>
        {!isAnswered ? (
          <BrandButton
            title={t("common.check")}
            onPress={() => { if (hasInput) answerExercise(typedValue.trim()); }}
            disabled={!hasInput}
            style={styles.bottomButton}
          />
        ) : null}
      </>
    );
  }

  // ---- AUDIO_RECOGNITION ----

  function renderAudioRecognition() {
    const arabicText = currentExercise?.arabic_text as string | undefined;
    return (
      <>
        <View style={styles.audioRecognitionCenter}>
          {arabicText ? (
            <View style={styles.audioRecognitionPlayWrap}>
              <PlayButton
                key={`audio-rec-${currentExerciseIndex}`}
                text={arabicText}
                cacheKey={`ar-${lessonId}-ex${currentExerciseIndex}`}
                category="lessons"
                audioUrl={currentExercise?.audio_url as string | undefined}
                size={48}
                autoPlay={true}
              />
              <Text style={styles.audioRecognitionHint}>{t("player.audioReplay")}</Text>
            </View>
          ) : (
            <Text style={styles.hookQuestion}>{t("player.audioUnavailable")}</Text>
          )}
        </View>
        {renderOptionGrid()}
      </>
    );
  }

  // ---- BUILD_SENTENCE ----

  function renderBuildSentence() {
    const selectedTiles = Array.isArray(selectedAnswer) ? selectedAnswer : [];
    const slots = Array.from({ length: answerSlotCount(currentExercise, exCorrectAnswer(currentExercise ?? {}, language, t)) }, (_, index) => `slot-${index}`);
    const canCheck = selectedTiles.length === slots.length && !isAnswered;
    const options = exOptions(currentExercise ?? {}, language, t);
    const remainingPlaced = new Map<string, number>();
    for (const tile of selectedTiles) remainingPlaced.set(tile, (remainingPlaced.get(tile) ?? 0) + 1);

    return (
      <>
        <View style={[styles.answerRow, isAnswered ? (answeredCorrectly ? styles.answerRowCorrect : styles.answerRowWrong) : null, containsArabic(exCorrectAnswer(currentExercise ?? {}, language, t)) ? styles.answerRowRtl : null]}>
          {slots.map((slot, index) => {
            const tile = selectedTiles[index];
            return (
              <Pressable
                key={`${slot}-${index}`}
                accessibilityRole="button"
                disabled={!tile || isAnswered}
                onPress={() => removeBuildTile(index)}
                style={[styles.answerSlot, tile ? styles.answerSlotFilled : null]}
              >
                {tile ? renderMaybeArabic(tile, styles.tileArabicText, styles.tileText) : <Text style={styles.emptySlotText}> </Text>}
              </Pressable>
            );
          })}
        </View>
        {!isAnswered && (exType(currentExercise ?? {}) === "BUILD_SENTENCE" || exType(currentExercise ?? {}) === "WORD_ORDER") ? (
          <View style={styles.tileNote}>
            {exType(currentExercise ?? {}) === "WORD_ORDER" ? (
              <Icon name="arrow-back" size={14} color={WarshPalette.subtleBrown} />
            ) : null}
            <Text style={styles.tileNoteText}>
              {exType(currentExercise ?? {}) === "WORD_ORDER" ? t("player.wordOrderNote") : t("player.buildSentenceNote")}
            </Text>
          </View>
        ) : null}
        <View style={styles.tileWrap}>
          {options.map((option, index) => {
            // A placed tile leaves a dashed gap of the same size in the bank, so
            // learners can see what they have used. Duplicated words are
            // matched by count, first come first served.
            const used = (remainingPlaced.get(option) ?? 0) > 0;
            if (used) remainingPlaced.set(option, (remainingPlaced.get(option) ?? 0) - 1);
            return (
              <Pressable
                key={`${option}-${index}`}
                accessibilityRole="button"
                accessibilityState={{ disabled: used || isAnswered }}
                disabled={isAnswered || used}
                onPress={() => addBuildTile(option)}
                style={[styles.wordTile, used ? styles.wordTileUsed : null]}
              >
                <View style={used ? styles.wordTileHidden : null}>
                  {renderMaybeArabic(option, styles.tileArabicText, styles.tileText)}
                </View>
              </Pressable>
            );
          })}
        </View>
        {canCheck ? <BrandButton title={t("common.check")} onPress={checkBuildSentence} style={styles.bottomButton} /> : null}
      </>
    );
  }

  // ---- MATCHING ----
  // One pairing board: Arabic on one side, meanings (shuffled) on the other.
  // Tap either side, then its partner; pairs share a number. Tapping a paired
  // item unpairs it. The answer stays a left → right map for isAnswerCorrect.

  function setMatchPair(left: string, right: string | null) {
    if (isAnswered) return;
    setSelectedAnswer((current) => {
      const map = { ...(!Array.isArray(current) && current && typeof current === "object" ? current : {}) };
      for (const key of Object.keys(map)) {
        if (key === left || (right !== null && map[key] === right)) delete map[key];
      }
      if (right !== null) map[left] = right;
      return map;
    });
  }

  function renderMatching() {
    const pairs = exPairs(currentExercise ?? {}, language);
    const choices = shuffleStable(exOptions(currentExercise ?? {}, language, t), `${lessonId}-${currentExerciseIndex}`);
    const selectedMap = !Array.isArray(selectedAnswer) && selectedAnswer && typeof selectedAnswer === "object" ? selectedAnswer : {};
    const canCheck = pairs.length > 0 && pairs.every((pair) => selectedMap[pair.left]) && !isAnswered;
    const numberOfLeft = (left: string) => pairs.findIndex((pair) => pair.left === left) + 1;
    const leftOfChoice = (choice: string) => pairs.find((pair) => selectedMap[pair.left] === choice)?.left;

    function tapLeft(left: string) {
      if (isAnswered) return;
      if (matchActive?.side === "right") {
        setMatchPair(left, matchActive.value);
        setMatchActive(null);
        return;
      }
      if (selectedMap[left]) setMatchPair(left, null);
      setMatchActive(matchActive?.side === "left" && matchActive.value === left ? null : { side: "left", value: left });
    }

    function tapRight(choice: string) {
      if (isAnswered) return;
      if (matchActive?.side === "left") {
        setMatchPair(matchActive.value, choice);
        setMatchActive(null);
        return;
      }
      const pairedLeft = leftOfChoice(choice);
      if (pairedLeft) setMatchPair(pairedLeft, null);
      setMatchActive(matchActive?.side === "right" && matchActive.value === choice ? null : { side: "right", value: choice });
    }

    function badge(number: number, state: "neutral" | "correct" | "wrong") {
      return (
        <View style={[styles.matchBadge, state === "correct" ? styles.matchBadgeCorrect : state === "wrong" ? styles.matchBadgeWrong : null]}>
          <Text style={styles.matchBadgeText}>{number}</Text>
        </View>
      );
    }

    return (
      <>
        {/* Keyed so back-to-back matching exercises get a fresh scroller: React would
            otherwise reuse the native view and open the next one scrolled down. */}
        <ScrollView
          key={`matching-${currentExerciseIndex}`}
          style={styles.exerciseScroller}
          contentContainerStyle={[styles.exerciseScrollerContent, isAnswered ? { paddingBottom: feedbackHeight + 16 } : null]}
        >
          <View style={styles.matchBoard}>
            <View style={styles.matchColumn}>
              {pairs.map((pair) => {
                const paired = Boolean(selectedMap[pair.left]);
                const active = matchActive?.side === "left" && matchActive.value === pair.left;
                const correct = isAnswered && normalizeAnswer(matchChoiceText(selectedMap[pair.left])) === normalizeAnswer(pair.right);
                const state = !isAnswered ? "neutral" : correct ? "correct" : "wrong";
                return (
                  <Pressable
                    key={pair.left}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: isAnswered }}
                    disabled={isAnswered}
                    onPress={() => tapLeft(pair.left)}
                    style={[styles.matchCell, paired ? styles.matchCellPaired : null, active ? styles.matchCellActive : null, state === "correct" ? styles.optionCorrect : state === "wrong" ? styles.optionWrong : null]}
                  >
                    {paired ? badge(numberOfLeft(pair.left), state) : null}
                    <View style={styles.matchCellBody}>{renderMaybeArabic(pair.left, styles.matchingArabic, styles.matchingText)}</View>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.matchColumn}>
              {choices.map((choice, index) => {
                const choiceKey = matchChoiceKey(index, choice);
                const pairedLeft = leftOfChoice(choiceKey);
                const active = matchActive?.side === "right" && matchActive.value === choiceKey;
                const correct = isAnswered && Boolean(pairedLeft) && pairs.some((pair) => pair.left === pairedLeft && normalizeAnswer(pair.right) === normalizeAnswer(choice));
                const state = !isAnswered || !pairedLeft ? "neutral" : correct ? "correct" : "wrong";
                return (
                  <Pressable
                    key={`${choice}-${index}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled: isAnswered }}
                    disabled={isAnswered}
                    onPress={() => tapRight(choiceKey)}
                    style={[styles.matchCell, pairedLeft ? styles.matchCellPaired : null, active ? styles.matchCellActive : null, state === "correct" ? styles.optionCorrect : state === "wrong" ? styles.optionWrong : null]}
                  >
                    {pairedLeft ? badge(numberOfLeft(pairedLeft), state) : null}
                    <View style={styles.matchCellBody}>
                      {renderMaybeArabic(
                        choice,
                        state === "correct" ? styles.optionArabicTextCorrect : state === "wrong" ? styles.optionArabicTextWrong : styles.optionArabicText,
                        state === "correct" ? styles.optionTextCorrect : state === "wrong" ? styles.optionTextWrong : styles.matchingText,
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
        {!isAnswered && pairs.length > 0 ? (
          <View style={styles.matchCount}>
            <Icon name="checkmark" size={16} color={WarshPalette.sageDeep} />
            <Text style={styles.matchCountText}>
              {t("player.pairsMatched", { count: Object.keys(selectedMap).length, total: pairs.length })}
            </Text>
          </View>
        ) : null}
        {canCheck ? <BrandButton title={t("common.check")} onPress={() => answerExercise(selectedMap)} style={styles.bottomButton} /> : null}
      </>
    );
  }

  // ---- GRAMMAR_PARSE ----

  function renderGrammarParse() {
    const tokens = exParseTokens(currentExercise ?? {}, language, t);
    const labels = exLabels(currentExercise ?? {}, t).length > 0
      ? exLabels(currentExercise ?? {}, t)
      : Array.from(new Set(tokens.map((t) => t.label)));
    const selectedMap = !Array.isArray(selectedAnswer) && selectedAnswer && typeof selectedAnswer === "object" ? selectedAnswer : {};
    const canCheck = tokens.length > 0 && tokens.every((t) => selectedMap[t.word]) && !isAnswered;

    return (
      <>
        <ScrollView
          key={`parse-${currentExerciseIndex}`}
          style={styles.exerciseScroller}
          contentContainerStyle={[styles.exerciseScrollerContent, isAnswered ? { paddingBottom: feedbackHeight + 16 } : null]}
        >
          <View style={styles.parseSentence}>
            {tokens.map((token) => (
              <View key={token.word} style={styles.parseToken}>
                <ArabicText size="sm" style={styles.parseWord}>{token.word}</ArabicText>
                <Text style={styles.parseGloss}>{selectedMap[token.word] ?? token.gloss ?? t("player.chooseRole")}</Text>
              </View>
            ))}
          </View>
          {tokens.map((token) => (
            <View key={`${token.word}-labels`} style={styles.parseRow}>
              <View style={styles.parseRowWord}>
                <ArabicText size="sm" style={styles.matchingArabic}>{token.word}</ArabicText>
                {token.gloss ? <Text style={styles.parseGloss}>{token.gloss}</Text> : null}
              </View>
              <View style={styles.labelWrap}>
                {labels.map((label) => {
                  const selected = selectedMap[token.word] === label;
                  const correct = isAnswered && normalizeAnswer(label) === normalizeAnswer(token.label);
                  const wrong = isAnswered && selected && !correct;
                  return (
                    <Pressable
                      key={`${token.word}-${label}`}
                      accessibilityRole="button"
                      disabled={isAnswered}
                      onPress={() => updateMappedAnswer(token.word, label)}
                      style={[styles.labelChip, selected ? styles.labelChipSelected : null, correct ? styles.optionCorrect : wrong ? styles.optionWrong : null]}
                    >
                      {renderMaybeArabic(label, correct ? styles.optionArabicTextCorrect : wrong ? styles.optionArabicTextWrong : styles.optionArabicText, correct ? styles.optionTextCorrect : wrong ? styles.optionTextWrong : styles.optionText)}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
        {canCheck ? <BrandButton title={t("common.check")} onPress={() => answerExercise(selectedMap)} style={styles.bottomButton} /> : null}
      </>
    );
  }

  // ---- CONVERSATION_BUILDER ----

  function renderConversationBuilder() {
    // Schema v1.0 exercises carry the opening line in `prompt_line`, which
    // renderPractice already shows as the Arabic prompt card; the legacy
    // `conversation` transcript below is kept for older content only.
    const lines = (currentExercise?.conversation as Array<{ speaker: string; line: string }> | undefined) ?? [];
    return (
      <>
        {lines.length > 0 ? (
          <View style={styles.dialogueCard}>
            {lines.map((line, index) => (
              <View key={`${line.speaker}-${index}`} style={styles.dialogueLine}>
                <Text style={styles.dialogueSpeaker}>{line.speaker}</Text>
                {containsArabic(line.line) ? (
                  <ArabicText size="sm" style={styles.dialogueArabic}>{line.line}</ArabicText>
                ) : (
                  <Text style={styles.dialogueText}>{line.line}</Text>
                )}
              </View>
            ))}
          </View>
        ) : null}
        {renderOptionGrid()}
      </>
    );
  }

  // ---- Beat 1: HOOK ----

  function renderHook() {
    const hook = c.hook as Record<string, any> | undefined;
    const ayah = hook?.ayah as Record<string, any> | undefined;
    const ayahAr = ayah?.ar as string | undefined;
    const ayahAudioUrl = ayah?.audio_url as string | undefined;
    const noorIntro = localizedText(hook?.noor_intro, language);

    return (
      <View style={[styles.fullScreen, screenPadding]}>
        {renderFocusBar()}
        <View style={styles.centerStack}>
          {ayahAr ? <ArabicText size="lg" style={styles.hookAyah}>{ayahAr}</ArabicText> : null}
          {ayah?.label ? <Text style={styles.ayahRef}>{ayah.label as string}</Text> : null}
          {ayahAr && ayahAudioUrl ? (
            <View style={styles.revealPlayRow}>
              <PlayButton
                text={ayahAr}
                cacheKey={`hook-${ayah?.label ?? lessonId}`}
                category="lessons"
                audioUrl={ayahAudioUrl}
                size={22}
                autoPlay={hook?.autoplay === true}
              />
              <Text style={styles.revealListenLabel}>{t("player.listenToAyah")}</Text>
            </View>
          ) : null}
          <View style={styles.divider} />
          {noorIntro ? <Text style={[styles.hookQuestion, styles.hookBody, language === "ur" && styles.hookBodyUrdu]}>{withDirectionMark(noorIntro, language)}</Text> : null}
        </View>
        <BrandButton title={t("player.hookCta")} onPress={() => goToBeat(2)} style={styles.bottomButton} />
      </View>
    );
  }

  // ---- Beat 2: DISCOVER ----

  function renderDiscover() {
    const card = discoverCards[currentCardIndex];
    const isLastCard = currentCardIndex >= discoverCards.length - 1;

    // Extract display fields from raw discover card
    const cardType = card?.type as string | undefined;
    let arabicText: string | undefined;
    let translation: string | undefined;
    let transliteration: string | undefined;
    let explanation: string | undefined;

    let discoverImageUrl: string | undefined;

    if (card) {
      const text    = card.text    as Record<string, any> | undefined;
      const concept = card.concept as Record<string, any> | undefined;
      const expl    = card.explanation as Record<string, any> | undefined;
      const titleObj = card.title  as Record<string, any> | undefined;
      const bodyObj  = card.body   as Record<string, any> | undefined;
      const examples = card.examples as Array<Record<string, any>> | undefined;

      discoverImageUrl = resolveDiscoverImage(card.image_url as string | undefined);

      if (cardType === "GRAMMAR_NOTE") {
        arabicText    = titleObj?.ar as string | undefined;
        translation   = localizedText(titleObj, language);
        explanation   = localizedText(bodyObj, language);
      } else if (cardType === "SENTENCE") {
        arabicText    = text?.ar     as string | undefined;
        translation   = localizedText(text, language);
        transliteration = text?.translit as string | undefined;
      } else {
        arabicText    = (text?.ar ?? concept?.ar) as string | undefined;
        translation   = localizedText(text ?? concept, language);
        transliteration = text?.translit as string | undefined;
        const exampleLine = !text && examples?.[0]
          ? `${examples[0].ar as string} — ${localizedText(examples[0], language) ?? ""}`
          : undefined;
        explanation   = localizedText(expl, language) ?? exampleLine;
      }
    }

    return (
      <View style={[styles.fullScreen, screenPadding]}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("player.leaveLesson")}
            onPress={requestExit}
            style={styles.backButton}
          >
            <Icon name="close" size={24} color={WarshPalette.ink} />
          </Pressable>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={t("player.discoverOf", { current: currentCardIndex + 1, total: discoverCards.length })}
            style={styles.discoverDots}
          >
            {discoverCards.map((_, i) => (
              <View
                key={i}
                style={[styles.discoverDot, i <= currentCardIndex ? styles.discoverDotActive : null]}
              />
            ))}
          </View>
          <View style={styles.backButtonSpacer} />
        </View>

        {/* Not a fixed layout: a long explanation, Urdu meanings, or a small
            device would otherwise push the CTA off the bottom. */}
        <ScrollView
          style={styles.discoverScroll}
          contentContainerStyle={styles.discoverScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ transform: [{ translateX: swipeX }] }} {...discoverPan.panHandlers}>
            {discoverImageUrl ? (
              <Image
                source={{ uri: discoverImageUrl }}
                style={styles.discoverImage}
                contentFit="contain"
                // Image.prefetch above warms "memory-disk". Asking for "disk"
                // here threw away the in-memory half of that warm-up and made
                // every card pay a disk read and decode on the way in.
                cachePolicy="memory-disk"
                transition={150}
              />
            ) : null}

            {arabicText ? (
              <ArabicText size="lg" style={styles.discoverArabic}>{arabicText}</ArabicText>
            ) : null}
            {/* Quranic ayat are never shown in transliteration (product rule), even
                when the card carries one; it still keys the audio cache below. */}
            {transliteration && cardType !== "AYAH_PREVIEW" ? <Text style={styles.discoverTransliteration}>{transliteration}</Text> : null}

            {arabicText ? (
              <View style={styles.discoverPlayRow}>
                <PlayButton
                  key={currentCardIndex}
                  text={arabicText}
                  cacheKey={transliteration ?? arabicText}
                  category="lessons"
                  audioUrl={card?.audio_url as string | undefined}
                  size={20}
                  color={WarshPalette.parchment}
                  label={t("player.listen")}
                  autoPlay={true}
                />
              </View>
            ) : null}

            {translation || explanation ? <View style={styles.discoverDivider} /> : null}

            {translation ? (
              <>
                <Text style={styles.discoverEyebrow}>{t("player.meaningLabel")}</Text>
                <Text style={[styles.discoverMeaning, language === "ur" ? styles.discoverProseRtl : styles.discoverProseLtr]}>
                {withDirectionMark(translation, language)}
              </Text>
              </>
            ) : null}

            {explanation ? (
              <>
                <Text style={[styles.discoverEyebrow, translation ? styles.discoverEyebrowSpaced : null]}>
                  {t("player.whenYoudSayIt")}
                </Text>
                {/* An English explanation often opens with the Arabic word ("هَذَا means
                  'this'…"); Android's first-strong heuristic then lays the whole
                  paragraph out right-to-left and strands the full stop on the left.
                  `writingDirection` is iOS-only, so the direction mark does the job
                  on Android. */}
              <Text style={[styles.discoverExplanation, language === "ur" ? styles.discoverProseRtl : styles.discoverProseLtr]}>
                {withDirectionMark(explanation, language)}
              </Text>
              </>
            ) : null}
          </Animated.View>
        </ScrollView>

        <BrandButton
          title={isLastCard ? t("player.startPractising") : t("common.next")}
          onPress={() => {
            if (isLastCard) goToBeat(3);
            else setCurrentCardIndex((i) => i + 1);
          }}
          style={styles.bottomButton}
        />

        {renderExitConfirm()}
      </View>
    );
  }

  function renderExitConfirm() {
    // Only reached before the practice checkpoint: leaving costs the cards.
    const leaveLabel = lab ? t("lab.leave") : t("player.leaveLesson");
    return (
      <Modal
        visible={showExitConfirm}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={() => setShowExitConfirm(false)}
      >
        <View style={styles.exitOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowExitConfirm(false)} />
          <View style={[styles.exitDialog, dialog && styles.exitDialogWeb]} accessibilityRole="alert">
            <View style={styles.exitIcon}>
              <Icon name="log-out-outline" size={26} color={WarshPalette.parchment} />
            </View>
            <Text style={[styles.exitTitle, dialog && styles.exitTitleWeb]}>{lab ? t("lab.leaveTitle") : t("player.leaveLessonTitle")}</Text>
            <Text style={[styles.exitBody, dialog && styles.exitBodyWeb]}>
              {lab
                ? t("lab.leaveBody")
                : lesson?.template === "SPOKEN_PHRASES"
                  ? t("player.leavePhraseBody", { current: spPhraseIdx + 1, total: getSpPhrases().length })
                  : t("player.leaveLessonBody", { current: currentCardIndex + 1, total: discoverCards.length })}
            </Text>
            <BrandButton
              title={lab ? t("lab.keepGoing") : t("player.keepLearning")}
              onPress={() => setShowExitConfirm(false)}
              style={styles.exitPrimary}
            />
            {dialog ? (
              <DialogTextButton title={leaveLabel} danger onPress={() => leaveLesson(false)} />
            ) : (
              <BrandButton
                title={leaveLabel}
                variant="danger"
                onPress={() => leaveLesson(false)}
                style={styles.exitSecondary}
              />
            )}
          </View>
        </View>
      </Modal>
    );
  }

  // ---- Beat 3: PRACTICE ----

  function renderCurrentExercise() {
    const type = exType(currentExercise ?? {});

    if (type === "SHADOW_REPEAT") {
      const phrase = currentExercise?.phrase as Record<string, any> | undefined;
      return (
        <ShadowRepeatExercise
          arabic={phrase?.ar as string ?? ""}
          transliteration={phrase?.translit as string | undefined}
          translation={localizedText(phrase, language)}
          originalAudioUri={currentExercise?.audio_url as string | undefined}
          onComplete={(recorded) => {
            if (recorded) phrasesCompletedRef.current += 1;
            goToNextExercise();
          }}
        />
      );
    }
    if (type === "AUDIO_RECOGNITION")    return renderAudioRecognition();
    if (type === "WRITE_ARABIC")         return renderWriteArabic();
    if (type === "HARAKAH_PLACEMENT")    return renderHarakahPlacement();
    if (isTypedFillBlank(currentExercise)) return renderWriteArabic();
    if (type === "WORD_ORDER")           return renderBuildSentence();   // same tile-tap UX
    if (type === "BUILD_SENTENCE")       return renderBuildSentence();
    if (type === "MATCHING")             return renderMatching();
    if (type === "GRAMMAR_PARSE")        return renderGrammarParse();
    if (type === "CONVERSATION_BUILDER") {
      return (currentExercise?.response_mode as string | undefined) === "BUILD" ? renderBuildSentence() : renderConversationBuilder();
    }
    // TRANSLATE_TO_ARABIC, IDENTIFY_ROOT, MATCH_AYAH → auto-submit option grid
    return renderOptionGrid();
  }

  function renderPractice() {
    const instruction = exInstruction(currentExercise ?? {}, language, uiLanguage, t);
    const quietPrompt = exType(currentExercise ?? {}) === "TAP_TRANSLATION";
    const arabicTxt = exArabicText(currentExercise ?? {});
    const arabicAudioTxt = exAudioText(currentExercise ?? {});

    return (
      <View style={[styles.fullScreen, screenPadding]}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("player.leaveLesson")}
            onPress={requestExit}
            style={styles.backButton}
          >
            <Icon name="close" size={24} color={WarshPalette.ink} />
          </Pressable>
          <View style={styles.practiceProgressWrap}>{renderProgressBar()}</View>
          <View style={styles.backButtonSpacer} />
        </View>
        {instruction.heading ? (
          <Text style={quietPrompt ? styles.exercisePrompt : styles.exerciseHeading} accessibilityRole="header">
            {withDirectionMark(instruction.heading, instruction.headingLanguage)}
          </Text>
        ) : null}
        {instruction.detail ? (
          <Text style={instruction.detailStyle === "quote" ? styles.exerciseQuote : styles.exerciseDetail}>
            {withDirectionMark(
              instruction.detailStyle === "quote" ? `“${instruction.detail}”` : instruction.detail,
              instruction.detailLanguage,
            )}
          </Text>
        ) : null}
        {arabicTxt || instruction.cardText ? (
          <View style={styles.exerciseArabicCard}>
            {arabicTxt ? (
              <AnsweredWord
                key={currentExerciseIndex}
                motion={answerMotion}
                lineHeight={styles.exerciseArabic.lineHeight}
                enabled={!/[_…]|\.{3}/.test(arabicTxt)}
              >
                <ArabicText size="lg" style={styles.exerciseArabic}>{arabicTxt}</ArabicText>
              </AnsweredWord>
            ) : null}
            {instruction.cardText ? (
              <Text style={[styles.exerciseCardText, instruction.cardItalic && styles.exerciseCardTextItalic]}>
                {withDirectionMark(instruction.cardText, language)}
              </Text>
            ) : null}
            {arabicAudioTxt ? (
              <View style={styles.exercisePlayRow}>
                <PlayButton key={currentExerciseIndex} text={arabicAudioTxt} cacheKey={`${lessonId}-ex${currentExerciseIndex}`} category="lessons" audioUrl={currentExercise?.audio_url as string | undefined} size={20} autoPlay={true} />
              </View>
            ) : null}
          </View>
        ) : null}
        {renderCurrentExercise()}
        {renderFeedback()}
        {answersOnTap(currentExercise) ? (
          // Keeps the room for Next from the start, so the answers do not jump
          // up when it appears.
          <View style={styles.nextSlot}>
            {isAnswered ? (
              <AnswerRise motion={answerMotion} part="next">
                <BrandButton title={t("common.next")} onPress={goToNextExercise} style={styles.bottomButton} />
              </AnswerRise>
            ) : null}
          </View>
        ) : isAnswered ? (
          // Takes the place of the Check button that was just pressed.
          <BrandButton title={t("common.next")} onPress={goToNextExercise} style={styles.bottomButton} />
        ) : null}

        {renderExitConfirm()}
      </View>
    );
  }

  // ---- Beat 4: REVEAL ----

  function renderRevealAyah() {
    const reveal     = c.reveal as Record<string, any> | undefined;
    const ayah       = reveal?.ayah as Record<string, any> | undefined;
    const ayahAr     = ayah?.ar as string | undefined;
    const indices    = (reveal?.highlighted_word_indices as number[] | undefined) ?? [];
    const indexSet   = new Set(indices);
    const words      = splitWords(ayahAr);

    return (
      <ArabicText size="lg" style={styles.revealAyah}>
        {words.map((word, index) => (
          <Text key={`${word}-${index}`} style={indexSet.has(index) ? styles.highlightedWord : styles.revealAyahWord}>
            {index === 0 ? word : ` ${word}`}
          </Text>
        ))}
      </ArabicText>
    );
  }

  function renderQuranConnection(): React.ReactNode {
    const reveal = c.reveal as Record<string, any> | undefined;
    const ayah = reveal?.ayah as Record<string, any> | undefined;
    const hook = c.hook as Record<string, any> | undefined;
    const hookAyah = hook?.ayah as Record<string, any> | undefined;
    const ayahAr = ayah?.ar as string | undefined;
    if (!ayahAr) return null;
    const indices = (reveal?.highlighted_word_indices as number[] | undefined) ?? [];
    const learnedWords = splitWords(ayahAr).filter((_, index) => indices.includes(index));
    const ayahAudioUrl = (ayah?.audio_url ?? hookAyah?.audio_url) as string | undefined;

    return (
      <View style={styles.closeSection}>
        <Text style={styles.closeSectionEyebrow}>{t("player.quranConnection")}</Text>
        <Text style={styles.closeSectionTitle}>{t("player.revealHeading")}</Text>
        <View style={styles.revealAyahCard}>
          {renderRevealAyah()}
          {ayah?.label ? <Text style={styles.ayahRef}>{ayah.label as string}</Text> : null}
          {ayahAudioUrl ? (
            <View style={styles.revealPlayRow}>
              <PlayButton
                text={ayahAr}
                cacheKey={`reveal-${ayah?.label ?? lessonId}`}
                category="lessons"
                audioUrl={ayahAudioUrl}
                size={22}
              />
              <Text style={styles.revealListenLabel}>{t("player.listenToAyah")}</Text>
            </View>
          ) : null}
          {learnedWords.length > 0 ? (
            <View style={styles.revealLearnedSection}>
              <Text style={styles.revealLearnedLabel}>{t("player.wordsYouRecognised")}</Text>
              <View style={styles.revealWordChips}>
                {learnedWords.map((word, index) => (
                  <View key={`${word}-${index}`} style={styles.revealWordChip}>
                    <ArabicText size="sm" style={styles.revealWordChipText}>{word}</ArabicText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
        {learnedWords.length > 0 ? <Text style={styles.revealHighlightNote}>{t("player.revealHighlightNote")}</Text> : null}
      </View>
    );
  }

  // Only reachable from a beat-4 checkpoint saved by an older build.
  function renderReveal() {
    return (
      <View style={[styles.fullScreen, screenPadding, styles.revealScreen]}>
        {renderFocusBar()}
        <ScrollView style={styles.revealScroll} contentContainerStyle={styles.revealContent} showsVerticalScrollIndicator={false}>
          {renderQuranConnection()}
        </ScrollView>
        <BrandButton title={t("common.continue")} onPress={() => goToBeat(5)} style={styles.bottomButton} />
      </View>
    );
  }

  // ---- Beat 5: CLOSE ----

  function handleRetry() {
    exerciseResultsRef.current = [];
    missedExercisesRef.current = [];
    phrasesCompletedRef.current = 0;
    completionFiredRef.current = false;
    setFailResult(null);
    setCurrentExerciseIndex(0);
    goToBeat(3);
  }

  function missedKindLabel(ex: RawEx): string {
    switch (exType(ex)) {
      case "TAP_TRANSLATION":
      case "MATCH_AYAH":
      case "TRUE_FALSE":
        return t("player.missedMeaning");
      case "BUILD_SENTENCE":
      case "WORD_ORDER":
      case "CONVERSATION_BUILDER":
        return t("player.missedBuild");
      case "FILL_BLANK":
        return t("chapter.typeFillBlank");
      case "AUDIO_RECOGNITION":
        return t("player.missedListen");
      case "WRITE_ARABIC":
      case "TRANSLATE_TO_ARABIC":
        return t("player.missedWrite");
      case "HARAKAH_PLACEMENT":
        return t("player.missedHarakat");
      case "IDENTIFY_ROOT":
        return t("player.missedRoot");
      case "MATCHING":
        return t("chapter.typeMatching");
      case "GRAMMAR_PARSE":
        return t("player.missedGrammar");
      default:
        return "";
    }
  }

  // One row per missed exercise: its meaning, the kind of question, and the
  // Arabic it was about.
  function missedRow(ex: RawEx) {
    const answer = exCorrectAnswer(ex, language, t);
    const arabic = exArabicText(ex) ?? (containsArabic(answer) ? answer : undefined);
    let meaning: string | undefined;
    if (exType(ex) === "TAP_TRANSLATION") {
      meaning = (ex.direction as string | undefined) === "en_to_ar" ? localizedText(ex.prompt, language) : answer;
    } else if (exType(ex) === "BUILD_SENTENCE") {
      meaning = localizedText(ex.target_translation, language);
    } else if (exType(ex) === "TRANSLATE_TO_ARABIC") {
      meaning = localizedText(ex.source, language);
    } else if (exType(ex) === "WORD_ORDER") {
      meaning = localizedText(ex.context, language);
    } else if (exType(ex) === "FILL_BLANK") {
      meaning = localizedText(ex.hint, language);
    } else if (!containsArabic(answer) && answer) {
      meaning = answer;
    } else {
      meaning = exPrompt(ex, language, uiLanguage, t).text;
    }
    return { meaning: meaning ?? "", kind: missedKindLabel(ex), arabic: arabic ?? (containsArabic(answer) ? answer : undefined) };
  }

  function renderRetry() {
    const correctCount = failResult?.correctCount ?? 0;
    const totalScored = failResult?.totalScored ?? exercises.length;
    // Server-computed pass mark (70% of scored exercises, rounded up).
    const neededToPass = failResult?.requiredCorrect ?? Math.ceil(totalScored * 0.7);
    const missed = missedExercisesRef.current.map(missedRow);

    return (
      <View style={[styles.fullScreen, screenPadding, styles.closeScreen]}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("player.backToChapter")}
            onPress={() => leaveLesson(false)}
            style={styles.backButton}
          >
            <Icon name="close" size={24} color={WarshPalette.ink} />
          </Pressable>
        </View>
        <ScrollView
          style={styles.closeScroll}
          contentContainerStyle={styles.retryScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.retryCard}>
            <View style={styles.retryIcon}>
              <Icon name="refresh-outline" size={24} color={WarshPalette.wrongBorder} />
            </View>
            <View style={styles.retryCardText}>
              <Text style={styles.retryHeading} accessibilityRole="header">{t("player.retryTitle")}</Text>
              <Text style={styles.retryScore}>
                <Text style={styles.retryScoreStrong}>
                  {t("player.retryScore", { correct: correctCount, total: totalScored })}
                </Text>
                {` ${t("player.retryNeededCount", { count: neededToPass })}`}
              </Text>
            </View>
          </View>

          {missed.length > 0 ? (
            <View style={styles.missedSection}>
              <Text style={styles.missedKicker}>{t("player.missedKicker", { count: missed.length })}</Text>
              <Text style={styles.missedBody}>{t("player.missedBody")}</Text>
              <View style={styles.missedList}>
                {missed.map((row, index) => (
                  <View key={index} style={[styles.missedRow, index > 0 && styles.missedRowRule]}>
                    <View style={styles.missedRowText}>
                      {row.meaning ? (
                        <Text style={styles.missedMeaning}>{withDirectionMark(row.meaning, language)}</Text>
                      ) : null}
                      {row.kind ? <Text style={styles.missedKind}>{row.kind}</Text> : null}
                    </View>
                    {row.arabic ? <ArabicText size="sm" style={styles.missedArabic}>{row.arabic}</ArabicText> : null}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <Text style={styles.missedBody}>{t("player.missedBody")}</Text>
          )}
        </ScrollView>

        <BrandButton title={t("player.tryAgain")} onPress={handleRetry} style={styles.bottomButton} />
        <Pressable accessibilityRole="button" onPress={() => leaveLesson(false)} style={styles.retryBack}>
          <Text style={styles.retryBackText}>{t("player.backToChapter")}</Text>
        </Pressable>
      </View>
    );
  }

  // The finished lesson is told in short steps: celebrate, then the ayah the
  // learner can now read, then the streak — but only for the first lesson of
  // the streak day (`streakCelebration`). Later lessons that day skip the
  // streak step; the celebrate step shows "N lessons today" instead.
  function closeSteps(): Array<"celebrate" | "quran" | "streak"> {
    const reveal = c.reveal as Record<string, any> | undefined;
    const hasAyah = Boolean((reveal?.ayah as Record<string, any> | undefined)?.ar);
    const steps: Array<"celebrate" | "quran" | "streak"> = ["celebrate"];
    if (!lab && hasAyah) steps.push("quran");
    if (completionResult?.streakCelebration) steps.push("streak");
    return steps;
  }

  async function finishClose() {
    if (preview) {
      leaveLesson(false);
      return;
    }
    const shouldShowStreakCelebration = Boolean(completionResult?.streakCelebration);
    const achievements = completionResult?.newAchievements ?? [];
    if (achievements.length > 0) {
      const nextRoute = shouldShowStreakCelebration ? "commitment" : "tabs";
      router.push({ pathname: "/(app)/milestone-celebration", params: { achievements: JSON.stringify(achievements), nextRoute } });
    } else if (shouldShowStreakCelebration && await shouldOfferCommitmentPrompt(userId)) {
      router.push({ pathname: "/(app)/streak-commitment", params: { source: "celebration" } });
    } else {
      router.replace("/(app)/(tabs)");
    }
  }

  function renderStepDots(index: number, total: number) {
    if (total < 2) return null;
    return (
      <View style={styles.stepDots} accessible accessibilityLabel={t("player.stepOf", { step: index + 1, total })}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[styles.stepDot, i < index ? styles.stepDotDone : null, i === index ? styles.stepDotCurrent : null]}
          />
        ))}
      </View>
    );
  }

  // Web has no back gesture, so on the Focus layout the screens without a top
  // row of their own get close plus the lesson's step progress. On the hook
  // nothing has been learned yet, so close leaves without asking.
  function renderFocusBar() {
    if (!focusWeb) return null;
    return (
      <View style={styles.topRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("player.leaveLesson")}
          onPress={currentBeat === 1 ? () => leaveLesson(false) : requestExit}
          style={styles.backButton}
        >
          <Icon name="close" size={24} color={WarshPalette.ink} />
        </Pressable>
        {renderStepDots(currentBeat - 1, LESSON_BEATS)}
        <View style={styles.backButtonSpacer} />
      </View>
    );
  }

  function noorMessage(): string {
    const isSpoken = lesson?.template === "SPOKEN_PHRASES";
    const phrasesLearned = phrasesCompletedRef.current;
    const spokenPhraseCount = phrasesLearned > 0 ? phrasesLearned : 1;
    const closeBlock = c.close as Record<string, any> | undefined;
    return isSpoken && !lab
      ? t("player.closeSpokenTip", {
          count: spokenPhraseCount,
          suffix: spokenPhraseCount !== 1 ? "s" : "",
        })
      : localizedText(closeBlock?.noor_message, language) ?? t("player.closeDefaultTip");
  }

  function renderNoorBubble() {
    return (
      <View style={styles.noorBubbleRow}>
        <View style={styles.noorAvatar}>
          <ArabicText size="sm" style={styles.noorAvatarText}>ن</ArabicText>
        </View>
        <View style={styles.noorBubble}>
          <Text style={styles.noorLabel}>{t("profile.noor")}</Text>
          <Text style={styles.noorTip}>{withDirectionMark(noorMessage(), language)}</Text>
        </View>
      </View>
    );
  }

  function renderCloseCelebrate(index: number, total: number) {
    const chapterBonus = completionResult?.chapterBonusXp ?? 0;
    // ?? not ||: a server-reported 0 (replay, or a lesson skipped by placement)
    // must not fall through to the lesson's nominal reward and show "+10".
    const earnedPoints = (completionResult?.xpEarned ?? lesson?.xpReward ?? 10) + chapterBonus;
    const streak = completionResult?.currentStreak ?? 1;
    const isSpoken = lesson?.template === "SPOKEN_PHRASES";
    const phrasesLearned = phrasesCompletedRef.current;
    const spokenPhraseCount = phrasesLearned > 0 ? phrasesLearned : 1;
    const wordsLearned = discoverCards.filter((card) => card.type === "WORD").length;
    const practiceCount = isSpoken ? spokenPhraseCount : exercises.length;
    const lessonsToday = completionResult?.lessonsCompletedToday ?? 0;
    // The streak was already celebrated on today's first lesson, so a later
    // lesson shows how many lessons today instead.
    const showLessonsToday = Boolean(completionResult) && !completionResult?.streakCelebration && lessonsToday >= 2;
    const hasQuranStep = closeSteps().includes("quran");

    return (
      <ScrollView
        style={styles.closeScroll}
        contentContainerStyle={styles.stepScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderStepDots(index, total)}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.celebrateCard}>
          <View style={styles.completionCornerTop} />
          <View style={styles.completionCornerBottom} />
          <View style={styles.celebrateRingOuter}>
            <View style={styles.celebrateRingInner}>
              <Icon name="checkmark" size={44} color={WarshPalette.parchment} />
            </View>
          </View>
          <Text style={styles.celebrateTitle} accessibilityRole="header">
            {lab ? t("lab.completeTitle") : t("player.lessonComplete")}
          </Text>
          <ArabicText size="md" style={styles.celebrateArabic}>بَارَكَ اللَّهُ فِيكَ</ArabicText>
          <Text style={styles.celebrateArabicMeaning}>{t("player.blessingMeaning")}</Text>

          {/* Without a server result these would be guesses (+10, 1 day). */}
          {!error && completionResult ? (
            <View style={styles.celebrateMetrics}>
              <View style={styles.celebrateMetric}>
                <Text style={styles.celebrateMetricValue}>+{earnedPoints}</Text>
                <Text style={styles.celebrateMetricLabel}>{t("player.completionPoints")}</Text>
              </View>
              <View style={styles.celebrateMetric}>
                <Text style={styles.celebrateMetricValue}>{wordsLearned > 0 ? wordsLearned : practiceCount}</Text>
                <Text style={styles.celebrateMetricLabel}>
                  {wordsLearned > 0 ? t("player.completionWords") : t("player.completionPractice")}
                </Text>
              </View>
              <View style={styles.celebrateMetric}>
                <Text style={styles.celebrateMetricValue}>{showLessonsToday ? lessonsToday : streak}</Text>
                <Text style={styles.celebrateMetricLabel}>
                  {showLessonsToday ? t("player.completionLessonsToday") : t("player.completionStreak")}
                </Text>
              </View>
            </View>
          ) : null}

          {completionResult?.chapterJustCompleted ? (
            <Text style={styles.chapterUnlockedBadge}>{t("player.nextChapterUnlocked")}</Text>
          ) : null}
          {completionResult && !completionResult.streakCelebration ? (
            <View style={styles.streakSafeRow}>
              <Icon name="flame-outline" size={14} color={WarshPalette.gold} />
              <Text style={styles.streakSafeText}>{t("player.streakAlreadySafe")}</Text>
            </View>
          ) : null}
        </View>

        {lab ? <LabCanDoCard content={c} language={language} /> : null}
        {isSpoken && !lab && phrasesLearned > 0 ? (
          <Text style={styles.spPhrasesEarned}>
            {t("player.phrasesToSay", { count: phrasesLearned, suffix: phrasesLearned !== 1 ? "s" : "" })}
          </Text>
        ) : null}
        {/* Noor's recap lives on the Quran step when there is one. */}
        {!hasQuranStep ? renderNoorBubble() : null}
      </ScrollView>
    );
  }

  function renderCloseQuran(index: number, total: number) {
    const reveal = c.reveal as Record<string, any> | undefined;
    const ayah = reveal?.ayah as Record<string, any> | undefined;
    const hook = c.hook as Record<string, any> | undefined;
    const hookAyah = hook?.ayah as Record<string, any> | undefined;
    const ayahAr = (ayah?.ar as string | undefined) ?? "";
    const indices = (reveal?.highlighted_word_indices as number[] | undefined) ?? [];
    const ayahAudioUrl = (ayah?.audio_url ?? hookAyah?.audio_url) as string | undefined;
    const ayahMeaning = localizedText(ayah, language);

    return (
      <ScrollView
        style={styles.closeScroll}
        contentContainerStyle={styles.stepScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderStepDots(index, total)}
        <Text style={styles.stepTitle} accessibilityRole="header">{t("player.readThisNow")}</Text>
        {indices.length > 0 ? <Text style={styles.stepSubtitle}>{t("player.goldWordsNote")}</Text> : null}

        <View style={styles.stepAyahCard}>
          {renderRevealAyah()}
          {ayahMeaning ? (
            <Text style={[styles.stepAyahMeaning, language === "ur" ? styles.stepAyahMeaningUrdu : null]}>
              {withDirectionMark(ayahMeaning, language)}
            </Text>
          ) : null}
          {ayah?.label ? <Text style={styles.ayahRef}>{ayah.label as string}</Text> : null}
          {ayahAudioUrl ? (
            <View style={styles.revealPlayRow}>
              <PlayButton
                text={ayahAr}
                cacheKey={`reveal-${ayah?.label ?? lessonId}`}
                category="lessons"
                audioUrl={ayahAudioUrl}
                size={22}
              />
              <Text style={styles.revealListenLabel}>{t("player.listenToAyah")}</Text>
            </View>
          ) : null}
        </View>

        {renderNoorBubble()}
      </ScrollView>
    );
  }

  function renderCloseStreak(index: number, total: number) {
    const streak = completionResult?.currentStreak ?? 1;
    return (
      <ScrollView
        style={styles.closeScroll}
        contentContainerStyle={styles.stepScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderStepDots(index, total)}
        <View style={styles.streakStepBody}>
          <View style={styles.streakFlameCircle}>
            <Icon name="flame-outline" size={56} color={WarshPalette.gold} />
          </View>
          <Text style={styles.streakStepNumber}>{streak}</Text>
          <Text style={styles.streakStepLabel} accessibilityRole="header">{t("player.completionStreak")}</Text>
          <Text style={styles.streakStepText}>{t("player.streakStepBody", { next: streak + 1 })}</Text>

          <View style={styles.streakStepWeek}>
            <StreakWeekRow streak={streak} lastActiveDate={new Date()} showUpcoming />
          </View>
          <View style={styles.streakLegend}>
            <View style={styles.streakLegendItem}>
              <View style={styles.streakLegendDone} />
              <Text style={styles.streakLegendText}>{t("player.streakLegendDone")}</Text>
            </View>
            <View style={styles.streakLegendItem}>
              <View style={styles.streakLegendUpcoming} />
              <Text style={styles.streakLegendText}>{t("player.streakLegendUpcoming")}</Text>
            </View>
          </View>
          {streak < 7 ? <Text style={styles.streakFreezeHint}>{t("player.streakFreezeHint")}</Text> : null}
        </View>
      </ScrollView>
    );
  }

  function renderClose() {
    const steps = closeSteps();
    const index = Math.min(closeStep, steps.length - 1);
    const step = steps[index];
    const isLast = index === steps.length - 1;
    const hasFollowUp = (completionResult?.newAchievements?.length ?? 0) > 0 || Boolean(completionResult?.streakCelebration);
    const title = !isLast
      ? (step === "celebrate" && steps[index + 1] === "quran" ? t("player.seeItInQuran") : t("common.continue"))
      : (hasFollowUp || error ? t("common.continue") : t("player.backToLearn"));

    return (
      <View style={[styles.fullScreen, screenPadding, styles.closeScreen]}>
        {step === "celebrate" ? renderCloseCelebrate(index, steps.length) : null}
        {step === "quran" ? renderCloseQuran(index, steps.length) : null}
        {step === "streak" ? renderCloseStreak(index, steps.length) : null}
        <BrandButton
          title={title}
          onPress={() => {
            if (isLast) void finishClose();
            else setCloseStep(index + 1);
          }}
          loading={submitting}
          style={styles.bottomButton}
        />
      </View>
    );
  }

  // ---- SPOKEN_PHRASES template (SP1-SP4) ----

  function renderSP1Context() {
    const sp    = c.spoken_phrases as Record<string, any> | undefined;
    const scene = sp?.scene as Record<string, any> | undefined;
    const titleAr = scene?.ar as string | undefined;
    const titleText = localizedText(scene, language);
    const contextBody = localizedText(sp?.context_body, language);

    return (
      <View style={[styles.fullScreen, screenPadding]}>
        <View style={styles.centerStack}>
          {titleAr ? <ArabicText size="lg" style={styles.hookAyah}>{titleAr}</ArabicText> : null}
          {titleText ? <Text style={styles.spContextTitleEn}>{titleText}</Text> : null}
          <View style={styles.divider} />
          {contextBody ? <Text style={[styles.hookQuestion, styles.hookBody, language === "ur" && styles.hookBodyUrdu]}>{withDirectionMark(contextBody, language)}</Text> : null}
        </View>
        <BrandButton title={t("common.begin")} onPress={() => goToBeat(2)} style={styles.bottomButton} />
      </View>
    );
  }

  function getSpPhrases(): Array<Record<string, any>> {
    const sp = c.spoken_phrases as Record<string, any> | undefined;
    return (sp?.phrases ?? []) as Array<Record<string, any>>;
  }

  function advanceSpPhrase() {
    const total = getSpPhrases().length;
    if (spPhraseIdx >= total - 1) {
      setSpPhraseIdx(0);
      setSpPhraseStep("intro");
      setSpRecognitionAnswer(null);
      setSpRecognitionAnswered(false);
      goToBeat(3);
    } else {
      setSpPhraseIdx((i) => i + 1);
      setSpPhraseStep("intro");
      setSpRecognitionAnswer(null);
      setSpRecognitionAnswered(false);
    }
  }

  function renderSP2Phrases() {
    const phrases = getSpPhrases();
    const phraseRow = phrases[spPhraseIdx];
    const total = phrases.length;
    const phrase = phraseRow?.phrase as Record<string, any> | undefined;
    const arabicPhrase = phrase?.ar as string ?? "";
    const translit     = phrase?.translit as string | undefined;
    const translation  = localizedText(phrase, language) ?? "";

    // Build recognition options: correct translation + up to 3 others from sibling phrases
    const recognitionOptions: string[] = phrases.length >= 2
      ? [translation, ...phrases.filter((_, i) => i !== spPhraseIdx).map((p) => localizedText(p.phrase, language) ?? "").filter(Boolean)].slice(0, 4)
      : [];
    const hasRecognition = recognitionOptions.length >= 2;

    if (!phraseRow) {
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          <View style={styles.centerStack}><Text style={styles.hookQuestion}>{t("player.practiceNoPhrases")}</Text></View>
          <BrandButton title={t("common.continue")} onPress={() => goToBeat(3)} style={styles.bottomButton} />
        </View>
      );
    }

    if (spPhraseStep === "intro") {
      const steps = [t("player.shadowStepListen"), t("player.shadowStepSay"), t("player.shadowStepMoveOn")];
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          <View style={styles.topRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("player.leaveLesson")}
              onPress={requestExit}
              style={styles.backButton}
            >
              <Icon name="close" size={24} color={WarshPalette.ink} />
            </Pressable>
            <View
              style={styles.spProgressTrack}
              accessibilityRole="progressbar"
              accessibilityLabel={t("player.discoverOf", { current: spPhraseIdx + 1, total })}
            >
              <View style={[styles.spProgressFill, { width: `${(spPhraseIdx / Math.max(1, total)) * 100}%` as any }]} />
            </View>
            <View style={styles.backButtonSpacer} />
          </View>
          <View style={styles.spMetaRow}>
            <View style={styles.spChip}>
              <Icon name="mic-outline" size={13} color={WarshPalette.sageDeep} />
              <Text style={styles.spChipText}>{t("player.speaking")}</Text>
            </View>
            <Text style={styles.spMetaText}>{t("player.phrasesLearnedCount", { current: spPhraseIdx, total })}</Text>
          </View>
          <View style={styles.spPhraseCardLarge}>
            <ArabicText size="xl" style={styles.spPhraseArabic}>{arabicPhrase}</ArabicText>
            {translit ? <Text style={styles.discoverTransliteration}>{translit}</Text> : null}
            <Text style={styles.spPhraseMeaning}>{translation}</Text>
            <View style={styles.discoverPlayRow}>
              <PlayButton text={arabicPhrase} cacheKey={`sp-${spPhraseIdx}`} category="phrases" audioUrl={phraseRow?.audio_url as string | undefined} size={22} />
            </View>
          </View>
          <View style={styles.spSteps}>
            {steps.map((step, index) => (
              <View key={step} style={styles.spStep}>
                <View style={[styles.spStepNumber, index === 0 && styles.spStepNumberDone]}>
                  <Text style={[styles.spStepNumberText, index === 0 && styles.spStepNumberTextDone]}>{index + 1}</Text>
                </View>
                <Text style={[styles.spStepText, index === 0 && styles.spStepTextDone]}>{step}</Text>
              </View>
            ))}
          </View>
          <View style={styles.spacerFlex} />
          <BrandButton title={t("player.nowIllTry")} onPress={() => setSpPhraseStep("shadow")} style={styles.bottomButton} />
          {renderExitConfirm()}
        </View>
      );
    }

    if (spPhraseStep === "shadow") {
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          <Text style={styles.spPhraseCounter}>{t("player.discoverOf", { current: spPhraseIdx + 1, total })} · {t("player.speaking")}</Text>
          <ShadowRepeatExercise
            arabic={arabicPhrase}
            transliteration={translit}
            translation={translation}
            originalAudioUri={phraseRow?.audio_url as string | undefined}
            onComplete={(recorded) => {
              if (recorded) phrasesCompletedRef.current += 1;
              if (hasRecognition) setSpPhraseStep("recognition");
              else setSpPhraseStep("phraseComplete");
            }}
          />
        </View>
      );
    }

    if (spPhraseStep === "recognition") {
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          <Text style={styles.spPhraseCounter}>{t("player.discoverOf", { current: spPhraseIdx + 1, total })} · {t("player.meaningCheck")}</Text>
          <View style={styles.centerStack}>
            <ArabicText size="lg" style={styles.spPhraseArabic}>{arabicPhrase}</ArabicText>
            <Text style={[styles.hookQuestion, { marginTop: 16 }]}>{t("player.whatDoesThisMean")}</Text>
          </View>
          <AnswerOptions
            key={spPhraseIdx}
            options={recognitionOptions}
            chosen={spRecognitionAnswer ?? ""}
            isCorrect={(option) => option === translation}
            motion={spAnswerMotion}
            onAnswer={(option) => {
              if (spRecognitionAnswered) return;
              setSpRecognitionAnswer(option);
              setSpRecognitionResult(option === translation ? "correct" : "wrong");
              setSpRecognitionAnswered(true);
              setTimeout(() => setSpPhraseStep("phraseComplete"), ANSWER_DELAY_MS);
            }}
            renderLabel={renderOptionLabel}
          />
        </View>
      );
    }

    if (spPhraseStep === "phraseComplete") {
      const completed = spPhraseIdx + 1;
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          <View style={styles.centerStack}>
            <Text style={styles.spPhraseCompleteCount}>{t("player.phrasesLearnedCount", { current: completed, total })}</Text>
            <ArabicText size="lg" style={styles.closeArabic}>{arabicPhrase}</ArabicText>
            <Text style={[styles.hookQuestion, { marginTop: 8 }]}>{translation}</Text>
          </View>
          <BrandButton title={completed < total ? t("player.nextPhrase") : t("common.continue")} onPress={advanceSpPhrase} style={styles.bottomButton} />
        </View>
      );
    }

    return null;
  }

  function renderSP3Dialogue() {
    const sp       = c.spoken_phrases as Record<string, any> | undefined;
    const phrases  = getSpPhrases();
    const phraseMap = new Map(phrases.map((row) => [row.id as string, row.phrase as Record<string, any> | undefined]));
    const dialogue = (sp?.dialogue as Array<Record<string, any>> | undefined) ?? [];
    const lines = dialogue.map((line) => {
      const phrase = phraseMap.get(line.phrase_id as string);
      return {
        speaker: line.speaker as string ?? "",
        ar: phrase?.ar as string ?? "",
        en: localizedText(phrase, language),
        audioUrl: phrase?.audio_url as string | undefined,
      };
    });
    // The first speaker's lines are gold, the other's sage, so the turns read apart.
    const firstSpeaker = lines[0]?.speaker;

    return (
      <View style={[styles.fullScreen, screenPadding]}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("player.leaveLesson")}
            onPress={requestExit}
            style={styles.backButton}
          >
            <Icon name="close" size={24} color={WarshPalette.ink} />
          </Pressable>
        </View>
        <View style={styles.dialogueHeader}>
          <View style={styles.dialogueHeaderIcon}>
            <Icon name="chatbubble-outline" size={16} color={WarshPalette.sageDeep} />
          </View>
          <Text style={styles.dialogueTitle} accessibilityRole="header">{t("player.miniDialogue")}</Text>
        </View>
        <Text style={styles.dialogueIntro}>{t("player.dialogueIntro")}</Text>
        <ScrollView style={styles.exerciseScroller} contentContainerStyle={styles.exerciseScrollerContent}>
          <View style={styles.dialogueCard}>
            {lines.map((line, i) => (
              <View key={i} style={[styles.dialogueRow, i > 0 && styles.dialogueLineRule]}>
                {line.ar ? (
                  <PlayButton
                    text={line.ar}
                    cacheKey={`${lessonId}-dialogue-${i}`}
                    category="lessons"
                    audioUrl={line.audioUrl}
                    size={18}
                  />
                ) : null}
                <View style={styles.dialogueLineText}>
                  <Text style={[styles.dialogueSpeaker, line.speaker !== firstSpeaker && styles.dialogueSpeakerOther]}>
                    {line.speaker}
                  </Text>
                  <ArabicText size="md" style={styles.dialogueArabic}>{line.ar}</ArabicText>
                  {line.en ? <Text style={styles.dialogueTranslation}>{withDirectionMark(line.en, language)}</Text> : null}
                </View>
              </View>
            ))}
            {lines.length === 0 ? <Text style={styles.hookQuestion}>{t("player.dialogueSoon")}</Text> : null}
          </View>
        </ScrollView>
        <BrandButton title={t("common.continue")} onPress={() => goToBeat(5)} style={styles.bottomButton} />
        {renderExitConfirm()}
      </View>
    );
  }

  // ---- VERB_PATTERN template (Beat 2) ----

  function renderVerbPattern() {
    const table = c.conjugation_table as Record<string, any> | undefined;
    const rows  = table?.rows as Array<Record<string, any>> | undefined;

    if (!table || !rows || rows.length === 0) {
      return (
        <View style={[styles.fullScreen, screenPadding]}>
          {renderFocusBar()}
          <View style={styles.centerStack}>
            <View style={styles.verbPatternFallbackCard}>
              <Text style={styles.hookQuestion}>{t("player.verbPatternSoon")}</Text>
            </View>
          </View>
          <BrandButton title={t("common.continue")} onPress={() => goToBeat(3)} style={styles.bottomButton} />
          {renderExitConfirm()}
        </View>
      );
    }

    const patternNode = table.pattern_name as Record<string, any> | undefined;
    const patternName = localizedText(patternNode, language);
    const patternNameAr = patternNode?.ar as string | undefined;
    const patternDisplay = patternName ?? undefined;

    return (
      <ScrollView style={styles.verbPatternScreen} contentContainerStyle={[styles.verbPatternContent, screenPadding]} showsVerticalScrollIndicator={false}>
        {renderFocusBar()}
        {table.root ? (
          <View style={styles.verbRootPill}>
            <Text style={styles.verbRootPillText}>{table.root as string}</Text>
          </View>
        ) : null}

        {/* Base form — هُوَ conjugation shown as the reference form */}
        {rows[0] ? (
          <Text style={styles.verbBaseForm}>{(rows[0].conjugated as Record<string, any>)?.ar as string}</Text>
        ) : null}

        {(patternDisplay || patternNameAr) ? (
          <View style={styles.verbPatternNameRow}>
            {patternDisplay ? <Text style={styles.verbBaseMeaning}>{patternDisplay}</Text> : null}
            {patternDisplay && patternNameAr ? <Text style={styles.verbBaseMeaningSep}> - </Text> : null}
            {patternNameAr ? <ArabicText size="sm" style={styles.verbPatternNameAr}>{patternNameAr}</ArabicText> : null}
          </View>
        ) : null}

        <View style={styles.verbTableCard}>
          {rows.map((row, index) => {
            const pronoun    = row.pronoun    as Record<string, any> | undefined;
            const conjugated = row.conjugated as Record<string, any> | undefined;
            return (
              <View key={`row-${index}`} style={[styles.verbTableRow, index < rows.length - 1 ? styles.verbTableRowBorder : null]}>
                <View style={styles.verbTableLeft}>
                  <Text style={styles.verbPronounAr}>{pronoun?.ar as string}</Text>
                  <Text style={styles.verbPronounEn}> ({localizedText(pronoun, language)})</Text>
                </View>
                <Text style={styles.verbConjugatedForm}>{conjugated?.ar as string}</Text>
              </View>
            );
          })}
        </View>

        <BrandButton title={t("common.continue")} onPress={() => goToBeat(3)} style={StyleSheet.flatten([styles.bottomButton, styles.verbPatternContinueButton])} />
        {renderExitConfirm()}
      </ScrollView>
    );
  }

  // ---- Main render ----

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={WarshPalette.gold} />
      </View>
    );
  }

  if (!lesson) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.errorText}>{error ?? t("player.lessonNotFound")}</Text>
      </View>
    );
  }

  if (lab) {
    const closeLesson = requestExit;
    const labPadding = screenPadding;
    if (currentBeat === 5) return failResult ? renderRetry() : renderClose();
    if (currentBeat === 3) return renderPractice();
    return (
      <View style={styles.labRoot}>
        {currentBeat === 2 ? (
          <LabListenAndPhrases content={c} language={language} contentStyle={labPadding} onDone={() => goToBeat(3)} onClose={closeLesson} />
        ) : currentBeat === 4 ? (
          <LabSpeakAndMission
            content={c}
            language={language}
            contentStyle={labPadding}
            onLineSpoken={() => { phrasesCompletedRef.current += 1; }}
            onDone={() => goToBeat(5)}
            onClose={closeLesson}
          />
        ) : (
          <LabIntroScreen content={c} language={language} contentStyle={labPadding} onStart={() => goToBeat(2)} onClose={closeLesson} />
        )}
        {renderExitConfirm()}
      </View>
    );
  }

  if (lesson.template === "SPOKEN_PHRASES") {
    if (currentBeat === 5) return renderClose();
    if (currentBeat === 2) return renderSP2Phrases();
    if (currentBeat === 3) return renderSP3Dialogue();
    return renderSP1Context();
  }

  if (currentBeat === 1) return renderHook();
  if (currentBeat === 2) {
    if (lesson.template === "VERB_PATTERN") return renderVerbPattern();
    return renderDiscover();
  }
  if (currentBeat === 3) return renderPractice();
  if (currentBeat === 4) return renderReveal();
  if (failResult) return renderRetry();
  return renderClose();
}

const styles = StyleSheet.create({
  labRoot: {
    flex: 1,
    backgroundColor: WarshPalette.creamBg,
  },
  loadingScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: WarshPalette.creamBg,
  },
  fullScreen: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingBottom: 32,
    backgroundColor: WarshPalette.creamBg,
  },
  centerStack: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  hookAyah: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(28, "display"),
    lineHeight: desktopLineHeight(40, 28, "display"),
    textAlign: "center",
  },
  ayahRef: {
    marginTop: 8,
    color: WarshPalette.goldText,
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(12),
    fontStyle: "italic",
    textAlign: "center",
  },
  divider: {
    alignSelf: "stretch",
    height: StyleSheet.hairlineWidth,
    marginTop: 40,
    marginBottom: 40,
    backgroundColor: WarshPalette.defaultCardBorder,
  },
  hookQuestion: {
    maxWidth: 280,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: 22,
    textAlign: "center",
  },
  // The story paragraph that frames a lesson: a readable column, and Urdu at
  // 18/34 aligned right rather than small and centred (finding M16).
  hookBody: {
    maxWidth: 360,
    color: WarshPalette.ink,
    fontSize: FontSizes.bodyL,
    lineHeight: 26,
  },
  // Full width of the 360 column, centred: `alignSelf: "stretch"` under a
  // maxWidth left the box against the left edge on wide web layouts.
  hookBodyUrdu: {
    alignSelf: "center",
    width: "100%",
    fontFamily: Fonts.urduFallback,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(34, 18),
    textAlign: "right",
    writingDirection: "rtl",
  },
  bottomButton: {
    alignSelf: "stretch",
  },
  nextSlot: {
    minHeight: 56,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  backButtonSpacer: {
    width: 44,
    height: 44,
  },
  discoverDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  discoverDot: {
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: WarshPalette.cream,
  },
  discoverDotActive: {
    backgroundColor: WarshPalette.navy,
  },
  discoverScroll: {
    flex: 1,
  },
  discoverScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingTop: Spacing.sm,
    // Room under the last line so it does not sit on the Next button at large font scales.
    paddingBottom: Spacing.md,
  },
  discoverImage: {
    width: 196,
    height: 196,
    alignSelf: "center",
  },
  discoverArabic: {
    marginTop: Spacing.lg,
    color: WarshPalette.ink,
    fontSize: FontSizes.arabicDiscover,
    lineHeight: LineHeights.arabicDiscover,
    textAlign: "center",
  },
  discoverTranslation: {
    marginTop: 8,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(18, 12),
    textAlign: "center",
  },
  // Spec-11 §2.4: helper text is muted ink, never gold. This was gold on
  // parchment (~2.2:1) and effectively unreadable.
  discoverTransliteration: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.italic,
    fontSize: FontSizes.transliteration,
    fontStyle: "italic",
    lineHeight: LineHeights.transliteration,
    textAlign: "center",
  },
  discoverPlayRow: {
    alignItems: "center",
    marginTop: Spacing.lg,
  },
  discoverDivider: {
    height: 1,
    marginVertical: Spacing.xl,
    backgroundColor: WarshPalette.cream,
  },
  discoverEyebrow: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.label,
    lineHeight: LineHeights.label,
    letterSpacing: 1.4,
  },
  discoverEyebrowSpaced: {
    marginTop: Spacing.lg,
  },
  discoverMeaning: {
    marginTop: Spacing.xs,
    color: WarshPalette.ink,
    fontFamily: Fonts.displaySemiBold,
    fontSize: FontSizes.displayL,
    lineHeight: LineHeights.displayL,
  },
  discoverExplanation: {
    marginTop: Spacing.xs,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyL,
    lineHeight: LineHeights.bodyL,
  },
  discoverProseLtr: {
    textAlign: "left",
    writingDirection: "ltr",
  },
  discoverProseRtl: {
    textAlign: "right",
    writingDirection: "rtl",
  },
  exitOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    backgroundColor: Colors.overlay,
  },
  exitDialog: {
    alignItems: "center",
    paddingTop: 28,
    paddingHorizontal: Spacing.gutter,
    paddingBottom: Spacing.lg,
    borderRadius: Radii.xl,
    backgroundColor: WarshPalette.parchmentBg,
  },
  exitDialogWeb: { width: "100%", maxWidth: 420, alignSelf: "center" },
  exitTitleWeb: { fontSize: 20, lineHeight: 26 },
  exitBodyWeb: { fontSize: 15, lineHeight: 22 },
  exitIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.navy,
    marginBottom: Spacing.lg,
  },
  exitTitle: {
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(20),
    lineHeight: desktopLineHeight(26, 20),
    textAlign: "center",
  },
  exitBody: {
    marginTop: Spacing.sm,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
    textAlign: "center",
  },
  exitPrimary: {
    alignSelf: "stretch",
    marginTop: Spacing.gutter,
  },
  exitSecondary: {
    alignSelf: "stretch",
    marginTop: 6,
    minHeight: 48,
  },
  exercisePlayRow: {
    alignItems: "center",
    marginTop: 4,
  },
  practiceProgressWrap: {
    flex: 1,
    marginHorizontal: Spacing.md,
  },
  progressTrack: {
    flexDirection: "row",
    height: 4,
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: WarshPalette.defaultCardBorder,
  },
  progressSegment: {
    flex: 1,
    height: 4,
  },
  progressSegmentFilled: {
    backgroundColor: WarshPalette.sage,
  },
  progressSegmentEmpty: {
    backgroundColor: WarshPalette.defaultCardBorder,
  },
  spProgressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: WarshPalette.sageSoft,
    overflow: "hidden",
  },
  spProgressFill: { height: "100%", backgroundColor: WarshPalette.sageDeep },
  spMetaRow: {
    marginTop: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  spChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.full,
    backgroundColor: WarshPalette.correctBg,
  },
  spChipText: {
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(12),
  },
  spMetaText: {
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
  },
  spPhraseCardLarge: {
    marginTop: Spacing.gutter,
    alignItems: "center",
    paddingTop: 32,
    paddingHorizontal: Spacing.gutter,
    paddingBottom: 28,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: WarshPalette.cream,
    backgroundColor: WarshPalette.highlightBgSoft,
  },
  spPhraseMeaning: {
    marginTop: 10,
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(17),
    lineHeight: desktopLineHeight(24, 17),
    textAlign: "center",
  },
  spSteps: { marginTop: Spacing.xl, gap: Spacing.md },
  spStep: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  spStepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.waveformGoldIdle,
  },
  spStepNumberDone: { backgroundColor: WarshPalette.sageDeep },
  spStepNumberText: { color: WarshPalette.bodyBrown, fontFamily: Fonts.bold, fontSize: desktopFontSize(12) },
  spStepNumberTextDone: { color: WarshPalette.white },
  spStepText: {
    flex: 1,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
  },
  spStepTextDone: { color: WarshPalette.ink },
  spacerFlex: { flex: 1 },
  dialogueHeader: {
    marginTop: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dialogueHeaderIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.correctBg,
  },
  dialogueTitle: {
    flex: 1,
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(20),
    lineHeight: desktopLineHeight(26, 20),
  },
  dialogueIntro: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
  },
  dialogueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: Spacing.md,
  },
  dialogueLineRule: {
    borderTopWidth: 0.5,
    borderTopColor: WarshPalette.waveformGoldIdle,
  },
  dialogueLineText: { flex: 1, minWidth: 0 },
  dialogueSpeakerOther: { color: WarshPalette.sageDeep },
  dialogueTranslation: {
    marginTop: 2,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
  },
  exerciseHeading: {
    marginTop: 32,
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(26, 18),
  },
  exerciseDetail: {
    marginTop: 6,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
  },
  exerciseQuote: {
    marginTop: 6,
    color: WarshPalette.navy,
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(20),
    lineHeight: desktopLineHeight(28, 20),
  },
  exerciseCardText: {
    marginTop: Spacing.sm,
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(26, 18),
    textAlign: "center",
  },
  exerciseCardTextItalic: {
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    color: WarshPalette.bodyBrown,
  },
  matchCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  matchCountText: {
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
  },
  tileNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.sm,
  },
  tileNoteText: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  retryScrollContent: {
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
  },
  retryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
    paddingVertical: Spacing.gutter,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: WarshPalette.wrongBorderSoft,
    backgroundColor: WarshPalette.wrongBg,
  },
  retryIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.white,
    alignItems: "center",
    justifyContent: "center",
  },
  retryCardText: { flex: 1, gap: 2 },
  retryHeading: {
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(22),
    lineHeight: desktopLineHeight(28, 22),
  },
  retryScore: {
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
  },
  retryScoreStrong: {
    color: WarshPalette.wrongText,
    fontFamily: Fonts.bold,
  },
  missedSection: { marginTop: Spacing.gutter },
  missedKicker: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  missedBody: {
    marginTop: 6,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
  },
  missedList: {
    marginTop: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 0.5,
    borderColor: WarshPalette.parchmentCardBorder,
    backgroundColor: WarshPalette.white,
    overflow: "hidden",
  },
  missedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: 10,
    paddingHorizontal: Spacing.lg,
  },
  missedRowRule: {
    borderTopWidth: 1,
    borderTopColor: WarshPalette.cream,
  },
  missedRowText: { flex: 1, gap: 2 },
  missedMeaning: {
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(20, 15),
  },
  missedKind: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  missedArabic: { color: WarshPalette.ink },
  retryBack: {
    minHeight: 48,
    marginTop: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  retryBackText: {
    color: WarshPalette.navy,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(16),
  },
  exercisePrompt: {
    marginTop: 32,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(20, 13),
  },
  exerciseArabicCard: {
    marginTop: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    padding: 16,
    backgroundColor: WarshPalette.parchmentBg,
  },
  exerciseArabic: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(28, "display"),
    lineHeight: desktopLineHeight(40, 28, "display"),
    textAlign: "center",
  },
  // WRITE_ARABIC / HARAKAH_PLACEMENT
  writeArabicContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 4,
    gap: 12,
  },
  writeArabicInput: {
    borderWidth: 1.5,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.md,
    padding: 16,
    fontSize: desktopFontSize(24, "display"),
    fontFamily: Fonts.arabic,
    color: WarshPalette.ink,
    backgroundColor: WarshPalette.white,
    minHeight: 64,
  },
  harakahInput: {
    fontSize: desktopFontSize(28, "display"),
  },
  harakahHintText: {
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    color: WarshPalette.bodyBrown,
    textAlign: "center",
  },
  hintButton: {
    alignSelf: "center",
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: WarshPalette.gold,
  },
  hintButtonText: {
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    color: WarshPalette.goldText,
  },
  hintRevealText: {
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    color: WarshPalette.bodyBrown,
    textAlign: "center",
  },
  hintRevealLetter: {
    fontFamily: Fonts.arabic,
    fontSize: desktopFontSize(20, "display"),
    color: WarshPalette.goldText,
  },

  audioRecognitionCenter: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 8,
    paddingBottom: 8,
  },
  audioRecognitionPlayWrap: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.cream,
    borderRadius: 80,
    padding: 28,
    marginBottom: 8,
    shadowColor: WarshPalette.ink,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  audioRecognitionHint: {
    marginTop: 8,
    fontSize: desktopFontSize(12),
    color: WarshPalette.ink,
    opacity: 0.5,
    fontFamily: Fonts.regular,
  },
  // Correct stays at full strength: deep sage text and a 2px border, so the
  // right answer never reads as disabled (finding H3).
  optionCorrect: {
    borderColor: WarshPalette.sageDeep,
    borderWidth: 2,
    backgroundColor: WarshPalette.correctBg,
  },
  optionWrong: {
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.wrongBg,
  },
  optionText: {
    color: WarshPalette.ink,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: LineHeights.bodyM,
    textAlign: "center",
  },
  optionTextCorrect: {
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyM,
    lineHeight: LineHeights.bodyM,
    textAlign: "center",
  },
  optionTextWrong: {
    color: WarshPalette.wrongText,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: LineHeights.bodyM,
    textAlign: "center",
  },
  optionArabicText: {
    color: WarshPalette.ink,
    textAlign: "center",
  },
  optionArabicTextCorrect: {
    color: WarshPalette.sageDeep,
    textAlign: "center",
  },
  optionArabicTextWrong: {
    color: WarshPalette.wrongText,
    textAlign: "center",
  },
  answerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 24,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    padding: 12,
  },
  answerRowCorrect: {
    borderColor: WarshPalette.sageDeep,
    backgroundColor: WarshPalette.correctBg,
  },
  answerRowWrong: {
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.wrongBg,
  },
  answerRowRtl: {
    flexDirection: "row-reverse",
  },
  answerSlot: {
    minWidth: 64,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    margin: 4,
    borderRadius: Radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: WarshPalette.creamBg,
  },
  answerSlotFilled: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    backgroundColor: WarshPalette.parchmentBg,
  },
  emptySlotText: {
    color: WarshPalette.subtleBrown,
  },
  tileWrap: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-end",
    justifyContent: "center",
    paddingBottom: 16,
  },
  wordTile: {
    minHeight: 56,
    justifyContent: "center",
    margin: 4,
    borderWidth: 1,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: WarshPalette.parchmentBg,
  },
  wordTileUsed: {
    borderStyle: "dashed",
    borderColor: WarshPalette.sageSoft,
    backgroundColor: "transparent",
  },
  wordTileHidden: {
    opacity: 0,
  },
  tileText: {
    color: WarshPalette.ink,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(21, 15),
    textAlign: "center",
  },
  tileArabicText: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(26, "display"),
    lineHeight: desktopLineHeight(38, 26, "display"),
    textAlign: "center",
  },
  exerciseScroller: {
    flex: 1,
    marginTop: 20,
  },
  exerciseScrollerContent: {
    paddingTop: 8,
    paddingBottom: 16,
  },
  matchBoard: {
    flexDirection: "row",
    gap: 10,
  },
  matchColumn: {
    flex: 1,
    gap: 10,
  },
  matchCell: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: WarshPalette.white,
  },
  matchCellPaired: {
    borderColor: WarshPalette.navy,
    backgroundColor: WarshPalette.parchmentBg,
  },
  matchCellActive: {
    borderWidth: 2,
    borderColor: WarshPalette.gold,
  },
  matchCellBody: {
    flex: 1,
    alignItems: "center",
  },
  matchBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.navy,
  },
  matchBadgeCorrect: {
    backgroundColor: WarshPalette.sageDeep,
  },
  matchBadgeWrong: {
    backgroundColor: WarshPalette.wrongBorder,
  },
  matchBadgeText: {
    color: WarshPalette.parchment,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  labelChipSelected: {
    borderColor: WarshPalette.gold,
    backgroundColor: WarshPalette.highlightBg,
  },
  matchingArabic: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(22, "display"),
    lineHeight: desktopLineHeight(32, 22, "display"),
    textAlign: "center",
  },
  matchingText: {
    color: WarshPalette.ink,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(21, 15),
    textAlign: "center",
  },
  parseSentence: {
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    justifyContent: "center",
    marginBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.highlightBorder,
    borderRadius: Radii.md,
    padding: 12,
    backgroundColor: WarshPalette.highlightBgSoft,
  },
  parseToken: {
    alignItems: "center",
    margin: 6,
  },
  parseWord: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(24, "display"),
    lineHeight: desktopLineHeight(34, 24, "display"),
    textAlign: "center",
  },
  parseGloss: {
    marginTop: 2,
    color: WarshPalette.goldText,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  parseRow: {
    marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.md,
    padding: 10,
    backgroundColor: WarshPalette.white,
  },
  parseRowWord: {
    alignItems: "center",
    marginBottom: 8,
  },
  labelWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  labelChip: {
    minHeight: 36,
    minWidth: "30%",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: WarshPalette.defaultCardBorder,
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: WarshPalette.creamBg,
  },
  dialogueCard: {
    marginTop: 20,
    borderWidth: 1,
    borderColor: WarshPalette.cream,
    borderRadius: Radii.xl,
    paddingVertical: 6,
    paddingLeft: 18,
    paddingRight: 12,
    backgroundColor: WarshPalette.highlightBgSoft,
  },
  dialogueLine: {
    marginBottom: 10,
  },
  dialogueSpeaker: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.bold,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  dialogueArabic: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(22, "display"),
    lineHeight: desktopLineHeight(32, 22, "display"),
    textAlign: "left",
  },
  dialogueText: {
    color: WarshPalette.ink,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(18, 12),
  },
  feedbackBar: {
    position: "absolute",
    overflow: "hidden",
    right: 24,
    bottom: 104,
    left: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radii.md,
    padding: 12,
  },
  feedbackCorrect: {
    borderColor: WarshPalette.correctBorder,
    backgroundColor: WarshPalette.correctBg,
  },
  feedbackWrong: {
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.wrongBg,
  },
  feedbackArabic: {
    color: WarshPalette.sageDeep,
    fontSize: desktopFontSize(16, "display"),
    lineHeight: desktopLineHeight(26, 16, "display"),
    textAlign: "left",
  },
  feedbackExplanation: {
    color: WarshPalette.ink,
    fontFamily: Fonts.regular,
    fontSize: FontSizes.bodyM,
    lineHeight: 22,
  },
  // Urdu reads 2–3pt smaller than Latin at the same size (finding H4).
  feedbackExplanationUrdu: {
    fontFamily: Fonts.urduFallback,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(34, 18),
    textAlign: "right",
    writingDirection: "rtl",
  },
  feedbackWrongTitle: {
    color: WarshPalette.wrongText,
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyM,
    lineHeight: 20,
  },
  feedbackWrongExplanation: {
    marginTop: 4,
  },
  // The right answer is named in sage, never in the colour that means wrong.
  feedbackCorrectAnswerArabic: {
    marginTop: 4,
    color: WarshPalette.sageDeep,
    fontSize: desktopFontSize(20, "display"),
    lineHeight: desktopLineHeight(30, 20, "display"),
    textAlign: "left",
  },
  feedbackCorrectAnswerText: {
    marginTop: 4,
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.semiBold,
    fontSize: FontSizes.bodyM,
    lineHeight: 20,
  },
  revealScreen: {
    backgroundColor: WarshPalette.creamBg,
  },
  revealScroll: {
    flex: 1,
  },
  revealContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingTop: 24,
    paddingBottom: 28,
  },
  revealEyebrow: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    letterSpacing: 1.4,
    textAlign: "center",
  },
  revealHeading: {
    alignSelf: "center",
    maxWidth: 330,
    marginTop: 10,
    marginBottom: 28,
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(26),
    lineHeight: desktopLineHeight(37, 26),
    textAlign: "center",
  },
  revealAyahCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 22,
    paddingVertical: 26,
    backgroundColor: WarshPalette.parchmentBg,
    shadowColor: WarshPalette.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 2,
  },
  revealAyah: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(29, "display"),
    lineHeight: desktopLineHeight(46, 29, "display"),
    textAlign: "center",
  },
  revealAyahWord: {
    color: WarshPalette.ink,
  },
  highlightedWord: {
    color: WarshPalette.goldText,
  },
  revealPlayRow: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
  },
  revealListenLabel: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
  },
  revealLearnedSection: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: WarshPalette.defaultCardBorder,
  },
  revealLearnedLabel: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  revealWordChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
  revealWordChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.highlightBorder,
    borderRadius: Radii.full,
    paddingHorizontal: 13,
    paddingVertical: 4,
    backgroundColor: WarshPalette.highlightBgSoft,
  },
  revealWordChipText: {
    color: WarshPalette.goldText,
    fontSize: desktopFontSize(20, "display"),
    lineHeight: desktopLineHeight(28, 20, "display"),
  },
  revealHighlightNote: {
    alignSelf: "center",
    maxWidth: 300,
    marginTop: 12,
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(19, 13),
    textAlign: "center",
  },
  closeSection: {
    alignSelf: "stretch",
    marginTop: 24,
  },
  closeSectionEyebrow: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    letterSpacing: 1.2,
  },
  closeSectionTitle: {
    marginTop: 4,
    marginBottom: 12,
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(17),
    lineHeight: desktopLineHeight(24, 17),
  },
  closeWeekHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  closeWeekStatus: {
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
  },
  closeWeekCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: WarshPalette.parchmentBg,
  },
  // Lesson-complete steps (celebrate → Quran → streak).
  stepScrollContent: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 24,
  },
  stepDots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginBottom: 20,
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: WarshPalette.ringTrack,
  },
  stepDotDone: {
    backgroundColor: WarshPalette.parchment,
  },
  stepDotCurrent: {
    width: 22,
    backgroundColor: WarshPalette.navy,
  },
  celebrateCard: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: Radii.xl,
    paddingHorizontal: 20,
    paddingVertical: 36,
    backgroundColor: WarshPalette.navy,
  },
  celebrateRingOuter: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 1,
    borderColor: WarshAlpha.goldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  celebrateRingInner: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
    borderColor: WarshPalette.gold,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.navyDeep,
  },
  celebrateTitle: {
    marginTop: 24,
    color: WarshPalette.white,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(28),
    lineHeight: desktopLineHeight(34, 28),
    textAlign: "center",
  },
  celebrateArabic: {
    marginTop: 8,
    color: WarshPalette.parchment,
    fontSize: desktopFontSize(26, "display"),
    lineHeight: desktopLineHeight(40, 26, "display"),
    textAlign: "center",
  },
  celebrateArabicMeaning: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    textAlign: "center",
  },
  celebrateMetrics: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8,
    marginTop: 32,
  },
  celebrateMetric: {
    flex: 1,
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 6,
    paddingVertical: 14,
    backgroundColor: WarshAlpha.onNavySurfaceFaint,
  },
  celebrateMetricValue: {
    color: WarshPalette.parchment,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(24),
    lineHeight: desktopLineHeight(30, 24),
  },
  celebrateMetricLabel: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  streakSafeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
  },
  streakSafeText: {
    color: WarshAlpha.onNavyMuted,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
  },
  stepTitle: {
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(24),
    lineHeight: desktopLineHeight(30, 24),
    textAlign: "center",
  },
  stepSubtitle: {
    marginTop: 6,
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(20, 14),
    textAlign: "center",
  },
  stepAyahCard: {
    marginTop: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.xl,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 18,
    backgroundColor: WarshPalette.parchmentBg,
    shadowColor: WarshPalette.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 2,
  },
  stepAyahMeaning: {
    marginTop: 10,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
    textAlign: "center",
  },
  stepAyahMeaningUrdu: {
    fontFamily: Fonts.urduFallback,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(32, 18),
  },
  noorBubbleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 18,
  },
  noorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.sageSoft,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.correctBg,
  },
  noorAvatarText: {
    color: WarshPalette.sageDeep,
    textAlign: "center",
  },
  noorBubble: {
    flex: 1,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: WarshPalette.correctBg,
  },
  streakStepBody: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  streakFlameCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1,
    borderColor: WarshPalette.cream,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.parchmentSoft,
  },
  streakStepNumber: {
    marginTop: 16,
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(64),
    lineHeight: desktopLineHeight(72, 64),
    fontVariant: ["tabular-nums"],
  },
  streakStepLabel: {
    color: WarshPalette.ink,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(20),
    lineHeight: desktopLineHeight(26, 20),
  },
  streakStepText: {
    maxWidth: 300,
    marginTop: 8,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(15),
    lineHeight: desktopLineHeight(22, 15),
    textAlign: "center",
  },
  streakStepWeek: {
    alignSelf: "stretch",
    marginTop: 28,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 14,
    backgroundColor: WarshPalette.white,
  },
  streakLegend: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginTop: 10,
  },
  streakLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  streakLegendDone: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: WarshPalette.navy,
  },
  streakLegendUpcoming: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: WarshPalette.goldDeep,
  },
  streakLegendText: {
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  streakFreezeHint: {
    marginTop: 18,
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
    textAlign: "center",
  },
  closeScreen: {
    backgroundColor: WarshPalette.creamBg,
  },
  closeScroll: {
    flex: 1,
  },
  closeScrollContent: {
    flexGrow: 1,
    paddingTop: 24,
    paddingBottom: 24,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  completionHero: {
    alignSelf: "stretch",
    alignItems: "center",
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.gold,
    borderRadius: Radii.xl,
    paddingHorizontal: 24,
    paddingVertical: 24,
    backgroundColor: WarshPalette.navy,
  },
  retryHero: {
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.wrongBg,
  },
  retryKicker: {
    color: WarshPalette.wrongText,
  },
  retryMonogram: {
    borderColor: WarshPalette.wrongBorder,
    backgroundColor: WarshPalette.white,
  },
  retryTitleText: {
    color: WarshPalette.ink,
  },
  retryArabicText: {
    color: WarshPalette.wrongText,
  },
  retryResultsCard: {
    borderColor: WarshPalette.wrongBorderSoft,
  },
  retryRecapCard: {
    borderColor: WarshPalette.wrongBorderSoft,
    backgroundColor: WarshPalette.wrongBg,
  },
  completionCornerTop: {
    position: "absolute",
    top: 12,
    left: 12,
    width: 32,
    height: 32,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: WarshPalette.gold,
    borderTopLeftRadius: 6,
  },
  completionCornerBottom: {
    position: "absolute",
    right: 12,
    bottom: 12,
    width: 32,
    height: 32,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: WarshPalette.gold,
    borderBottomRightRadius: 6,
  },
  completionKicker: {
    color: WarshPalette.parchment,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    letterSpacing: 1.6,
  },
  noorMonogram: {
    width: 56,
    height: 56,
    marginTop: 14,
    borderWidth: 1,
    borderColor: WarshPalette.gold,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: WarshPalette.navyDeep,
  },
  completeCardTitle: {
    marginTop: 12,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(25),
    color: WarshPalette.white,
    textAlign: "center",
  },
  closeArabic: {
    marginTop: 6,
    color: WarshPalette.parchment,
    fontSize: desktopFontSize(21, "display"),
    lineHeight: desktopLineHeight(32, 21, "display"),
    textAlign: "center",
  },
  completionResultsCard: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    paddingVertical: 15,
    backgroundColor: WarshPalette.parchmentBg,
  },
  completionMetric: {
    flex: 1,
    alignItems: "center",
  },
  completionMetricValue: {
    color: WarshPalette.ink,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(19),
    lineHeight: desktopLineHeight(25, 19),
  },
  completionMetricLabel: {
    marginTop: 2,
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    textAlign: "center",
  },
  completionMetricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    backgroundColor: WarshPalette.defaultCardBorder,
  },
  xpText: {
    color: WarshPalette.sage,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(24),
    lineHeight: desktopLineHeight(32, 24),
    textAlign: "center",
  },
  noorRecapCard: {
    alignSelf: "stretch",
    marginTop: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.sageSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: WarshPalette.correctBg,
  },
  noorRecapHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  noorLabel: {
    flex: 1,
    color: WarshPalette.sageDeep,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(18, 13),
  },
  meaningLanguageBadge: {
    borderRadius: Radii.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
    overflow: "hidden",
    color: WarshPalette.sageDeep,
    backgroundColor: WarshPalette.white,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
  },
  noorTip: {
    marginTop: 8,
    color: WarshPalette.bodyBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(14),
    lineHeight: desktopLineHeight(21, 14),
  },
  nextLessonReady: {
    marginTop: 15,
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.italic,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(19, 13),
    textAlign: "center",
  },
  errorText: {
    color: WarshPalette.wrongText,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(18, 12),
    textAlign: "center",
  },
  spContextTitleEn: {
    marginTop: 8,
    color: WarshPalette.goldText,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(18, 12),
    textAlign: "center",
    letterSpacing: 0.5,
  },
  spPhraseCounter: {
    marginBottom: 12,
    color: WarshPalette.subtleBrown,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    textAlign: "center",
  },
  spPhraseCard: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    padding: 20,
    backgroundColor: WarshPalette.parchmentBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  spPhraseArabic: {
    color: WarshPalette.ink,
    fontSize: desktopFontSize(32, "display"),
    lineHeight: desktopLineHeight(46, 32, "display"),
    textAlign: "center",
  },
  spPhraseCompleteCount: {
    color: WarshPalette.sage,
    fontFamily: Fonts.semiBold,
    fontSize: desktopFontSize(18),
    lineHeight: desktopLineHeight(26, 18),
    textAlign: "center",
    marginBottom: 8,
  },
  spPhrasesEarned: {
    marginTop: 8,
    color: WarshPalette.sage,
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(20, 13),
    textAlign: "center",
  },
  verbPatternScreen: {
    flex: 1,
    backgroundColor: WarshPalette.creamBg,
  },
  verbPatternContent: {
    paddingHorizontal: 24,
    paddingBottom: 40,
    alignItems: "center",
  },
  verbRootPill: {
    alignSelf: "center",
    backgroundColor: WarshPalette.gold,
    borderRadius: Radii.full,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginBottom: 20,
    marginTop: 8,
  },
  verbRootPillText: {
    color: WarshPalette.white,
    fontFamily: Fonts.arabic,
    fontSize: desktopFontSize(18, "display"),
    lineHeight: desktopLineHeight(26, 18, "display"),
    letterSpacing: 0.5,
  },
  verbBaseForm: {
    fontFamily: Fonts.arabic,
    fontSize: desktopFontSize(36, "display"),
    lineHeight: desktopLineHeight(52, 36, "display"),
    color: WarshPalette.goldText,
    textAlign: "center",
    writingDirection: "rtl",
  },
  verbBaseMeaning: {
    marginTop: 4,
    marginBottom: 8,
    fontFamily: Fonts.italic,
    fontStyle: "italic",
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(20, 13),
    color: WarshPalette.bodyBrown,
    textAlign: "center",
  },
  verbTableCard: {
    alignSelf: "stretch",
    backgroundColor: WarshPalette.white,
    borderRadius: Radii.md,
    borderWidth: 0.5,
    borderColor: WarshPalette.parchmentCardBorder,
    overflow: "hidden",
    marginVertical: 20,
  },
  verbTableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  verbTableRowBorder: {
    borderBottomWidth: 0.5,
    borderBottomColor: WarshPalette.parchmentBg,
  },
  verbTableLeft: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  verbPronounAr: {
    fontFamily: Fonts.arabic,
    fontSize: desktopFontSize(18, "display"),
    lineHeight: desktopLineHeight(28, 18, "display"),
    color: WarshPalette.ink,
  },
  verbPronounEn: {
    fontFamily: Fonts.regular,
    fontSize: desktopFontSize(12),
    lineHeight: desktopLineHeight(16, 12),
    color: WarshPalette.goldText,
  },
  verbConjugatedForm: {
    fontFamily: Fonts.arabic,
    fontSize: desktopFontSize(20, "display"),
    lineHeight: desktopLineHeight(30, 20, "display"),
    color: WarshPalette.goldText,
    textAlign: "right",
    writingDirection: "rtl",
  },
  verbPatternFallbackCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WarshPalette.parchmentCardBorder,
    borderRadius: Radii.md,
    padding: 24,
    backgroundColor: WarshPalette.parchmentBg,
    alignItems: "center",
  },
  verbPatternNameRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    flexWrap: "wrap",
    marginTop: 4,
    marginBottom: 8,
  },
  verbBaseMeaningSep: {
    fontFamily: Fonts.italic,
    fontStyle: "italic",
    fontSize: desktopFontSize(13),
    lineHeight: desktopLineHeight(20, 13),
    color: WarshPalette.bodyBrown,
  },
  verbPatternNameAr: {
    color: WarshPalette.bodyBrown,
  },
  chapterUnlockedBadge: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radii.full,
    backgroundColor: WarshPalette.sage,
    color: WarshPalette.creamBg,
    fontFamily: Fonts.bold,
    fontSize: desktopFontSize(12),
    overflow: "hidden",
  },
  verbPatternContinueButton: {
    alignSelf: "stretch",
  },
});
