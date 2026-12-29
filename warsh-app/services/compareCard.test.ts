// Run: npx tsx --test services/compareCard.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { compareHeading, compareSideBySide, compareTiles } from "./compareCard";

const ex = (ar: string) => ({ ar });

test("near and far pointing words are labelled, in either order", () => {
  const tiles = compareTiles("هَذَا وَذَٰلِكَ", [ex("هَذَا كِتَابٌ"), ex("ذَٰلِكَ مَسْجِدٌ")]);
  assert.deepEqual(tiles.map((t) => [t.distance, t.word]), [["near", "هَذَا"], ["far", "ذَٰلِكَ"]]);
  const group = compareTiles(undefined, [ex("أُولٰئِكَ طُلَّابٌ"), ex("هٰؤُلَاءِ طُلَّابٌ")]);
  assert.deepEqual(group.map((t) => t.distance), ["far", "near"]);
});

test("two near words are not a near and far card", () => {
  const tiles = compareTiles("هَذَا / هَذِهِ", [ex("هَذَا كِتَابٌ"), ex("هَذِهِ شَجَرَةٌ")]);
  assert.deepEqual(tiles.map((t) => t.distance), [null, null]);
  assert.deepEqual(tiles.map((t) => t.word), ["هَذَا", "هَذِهِ"]);
});

test("the compared word is shown only when the example is longer", () => {
  const words = compareTiles("فِي / عَلَى", [ex("الْكِتَابُ فِي الْحَقِيبَةِ"), ex("الْكِتَابُ عَلَى الْمَكْتَبِ")]);
  assert.deepEqual(words.map((t) => t.word), ["فِي", "عَلَى"]);
  assert.deepEqual(compareTiles("لَهُ / لَهَا", [ex("لَهُ"), ex("لَهَا")]).map((t) => t.word), [null, null]);
  // A title in another order must not label the wrong example.
  assert.deepEqual(compareTiles("عَابِدُونَ / عَبَدَ", [ex("عَبَدَ"), ex("عَابِدُونَ")]).map((t) => t.word), [null, null]);
});

test("long or uneven sets are stacked", () => {
  assert.equal(compareSideBySide([ex("لَهُ"), ex("لَهَا")]), true);
  assert.equal(compareSideBySide([ex("كِتَابَةٌ"), ex("كَاتِبٌ"), ex("مَكْتُوبٌ")]), false);
  assert.equal(compareSideBySide([ex("ذَهَبَ الطَّالِبُ إِلَى الْمَدْرَسَةِ"), ex("لَهَا")]), false);
});

test("a heading does not repeat the Arabic above it", () => {
  assert.equal(compareHeading("Near and far — هَذَا and ذَٰلِكَ", "هَذَا وَذَٰلِكَ"), "Near and far");
  assert.equal(compareHeading("قریب اور دور — هَذَا اور ذَٰلِكَ", "هَذَا وَذَٰلِكَ"), "قریب اور دور");
  assert.equal(compareHeading("Your name — اِسْمُكَ / اِسْمُكِ", undefined), "Your name — اِسْمُكَ / اِسْمُكِ");
  assert.equal(compareHeading("Starts with a noun — still nominal", "الطَّالِبُ"), "Starts with a noun — still nominal");
});
