import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonWord, nextLesson, wordForDay } from "../lib/notificationPlan";

const word = (ar: string) => ({ type: "WORD", text: { ar } });

test("a lesson word is found in its ayah whatever the vowels", () => {
  const content = {
    discover_cards: [{ type: "CONCEPT" }, word("كِتَاب"), word("الصِّرَاطُ")],
    hook: { ayah: { surah: 1, label: "Al-Fatiha 1:6 (excerpt)", ar: "ٱهْدِنَا ٱلصِّرَاطَ ٱلْمُسْتَقِيمَ" } },
  };
  assert.deepEqual(lessonWord(content), { arabic: "الصِّرَاطُ", reference: "Al-Fatiha 1:6", inEveryPrayer: true });
});

test("a word is never matched inside a longer word", () => {
  const content = { discover_cards: [word("رَب")], hook: { ayah: { surah: 1, label: "Al-Fatiha 1:2", ar: "رَبِّهِمْ" } } };
  assert.deepEqual(lessonWord(content), { arabic: "رَب", reference: null, inEveryPrayer: false });
});

test("lessons without a word card promise nothing", () => {
  assert.equal(lessonWord({ discover_cards: [{ type: "CONCEPT" }] }), null);
  assert.equal(lessonWord(null), null);
});

test("the word of the day prefers words with a Quran example", () => {
  const words = [{ id: 1, quranicExample: null }, { id: 2, quranicExample: {} }, { id: 3, quranicExample: {} }];
  assert.equal(wordForDay(words, 10)?.id, 2);
  assert.equal(wordForDay(words, 11)?.id, 3);
  assert.equal(wordForDay([words[0]], 5)?.id, 1);
  assert.equal(wordForDay([], 5), null);
});

test("a lesson added to a finished chapter does not replace the current one", () => {
  const course = {
    chapters: [
      { id: "c1", lessons: [{ id: "a" }, { id: "added" }] },
      { id: "c2", lessons: [{ id: "b" }, { id: "c" }, { id: "d" }] },
      { id: "c3", lessons: [{ id: "e" }] },
    ],
    chapterStateById: new Map([
      ["c1", { isLocked: false, isSatisfied: true }],
      ["c2", { isLocked: false, isSatisfied: false }],
      ["c3", { isLocked: true, isSatisfied: false }],
    ]),
    completedLessonIds: new Set(["a", "b"]),
    skippedLessonIds: new Set(["c"]),
  };
  assert.equal(nextLesson(course)?.id, "d");
  course.chapterStateById.set("c2", { isLocked: false, isSatisfied: true });
  assert.equal(nextLesson(course), null);
});
