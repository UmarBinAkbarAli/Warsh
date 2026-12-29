// What the app needs to write its reminders ahead of time: one word from the
// learner's next lesson, and the word of the day for the coming week.

const DAY_MS = 24 * 60 * 60 * 1000;
export const PLAN_DAYS = 8;

export function wordDayIndex(date: Date): number {
  return Math.floor(date.getTime() / DAY_MS);
}

/** The word of a given day. Words with a Quran example come first, as on the Vocabulary tab. */
export function wordForDay<T extends { quranicExample: unknown }>(words: T[], dayIndex: number): T | null {
  const quranic = words.filter((word) => word.quranicExample !== null);
  const pool = quranic.length > 0 ? quranic : words;
  return pool.length > 0 ? pool[dayIndex % pool.length] : null;
}

type Course<L extends { id: string }> = {
  chapters: { id: string; lessons: L[] }[];
  chapterStateById: Map<string, { isLocked: boolean; isSatisfied: boolean }>;
  completedLessonIds: Set<string>;
  skippedLessonIds: Set<string>;
};

/**
 * The lesson the Learn tab offers next. A chapter that was already finished
 * stays behind the learner even when a lesson is added to it later.
 */
export function nextLesson<L extends { id: string }>(course: Course<L>): L | null {
  const chapter = course.chapters.find(({ id }) => {
    const state = course.chapterStateById.get(id);
    return state && !state.isLocked && !state.isSatisfied;
  });
  return (
    chapter?.lessons.find(({ id }) => !course.completedLessonIds.has(id) && !course.skippedLessonIds.has(id)) ?? null
  );
}

/** Letters only, so a word card can be found in the fully voweled ayah. */
function letters(text: string) {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[ٱأإآ]/g, "ا")
    .trim();
}

export type LessonWord = {
  arabic: string;
  /** Where the word stands in the lesson's own ayah, for example "Al-Fatiha 1:6". */
  reference: string | null;
  /** True for Al-Fatiha, which is recited in every prayer. */
  inEveryPrayer: boolean;
};

/**
 * The word a reminder can promise: always one the lesson teaches, and by
 * preference one that is in the lesson's ayah.
 */
export function lessonWord(content: unknown): LessonWord | null {
  const lesson = (content ?? {}) as Record<string, any>;
  const cards = Array.isArray(lesson.discover_cards) ? lesson.discover_cards : [];
  const words = cards.filter((card) => card?.type === "WORD" && typeof card.text?.ar === "string" && card.text.ar.trim());
  if (words.length === 0) return null;

  const ayahs = [lesson.hook?.ayah, lesson.reveal?.ayah].filter((ayah) => typeof ayah?.ar === "string");
  for (const { text } of words) {
    const word = letters(text.ar);
    const ayah = ayahs.find(({ ar }) => word && ` ${letters(ar)} `.includes(` ${word} `));
    if (ayah) {
      const label = typeof ayah.label === "string" ? ayah.label.replace(/\s*\(.*\)\s*$/, "") : "";
      return { arabic: text.ar.trim(), reference: label || null, inEveryPrayer: ayah.surah === 1 };
    }
  }
  return { arabic: words[0].text.ar.trim(), reference: null, inEveryPrayer: false };
}
