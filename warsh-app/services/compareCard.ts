// Works out what a "compare" lesson card shows, from the two or more examples it
// holds. Nothing here is written for a single lesson: every label comes from the
// Arabic itself, so a card without one of these patterns simply shows its examples.

export type CompareExample = { ar: string; translit?: string; meaning?: string };

export type CompareTile = {
  distance: "near" | "far" | null;
  /** The word being compared, when the example is a longer phrase around it. */
  word: string | null;
  example: CompareExample;
};

/** Letters only: no harakat, tatweel, hamza seats or punctuation. */
export function plainArabic(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/[.؟?!،:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const NEAR_WORDS = ["هذا", "هذه", "هؤلاء"];
const FAR_WORDS = ["ذلك", "تلك", "اولئك"];

function distanceOf(arabic: string): CompareTile["distance"] {
  const first = plainArabic(arabic).split(" ")[0];
  if (NEAR_WORDS.includes(first)) return "near";
  return FAR_WORDS.includes(first) ? "far" : null;
}

/** "فِي / عَلَى" beside two sentences: the word each sentence is there to show. */
function comparedWords(title: string | undefined, examples: CompareExample[]): string[] | null {
  const words = (title ?? "").split(/\s*[/،]\s*/).filter(Boolean);
  if (words.length !== examples.length) return null;
  const inside = words.every((word, i) => {
    const example = plainArabic(examples[i].ar);
    const plain = plainArabic(word);
    return plain !== "" && plain !== example && ` ${example} `.includes(` ${plain} `);
  });
  return inside ? words : null;
}

export function compareTiles(title: string | undefined, examples: CompareExample[]): CompareTile[] {
  const distances = examples.map(({ ar }) => distanceOf(ar));
  const nearAndFar = examples.length === 2 && distances.includes("near") && distances.includes("far");
  const words = nearAndFar
    ? examples.map(({ ar }) => ar.trim().split(/\s+/)[0])
    : comparedWords(title, examples);

  return examples.map((example, i) => ({
    distance: nearAndFar ? distances[i] : null,
    word: words && plainArabic(words[i]) !== plainArabic(example.ar) ? words[i] : null,
    example,
  }));
}

// About two lines of Arabic in half a phone's width.
const LONGEST_SIDE_BY_SIDE = 20;

/** Side by side when the examples pair up and are short enough to read there. */
export function compareSideBySide(examples: CompareExample[]): boolean {
  return examples.length % 2 === 0 && examples.every(({ ar }) => plainArabic(ar).length <= LONGEST_SIDE_BY_SIDE);
}

/** "Near and far — هَذَا and ذَٰلِكَ" under those same words: the ending says them twice. */
export function compareHeading(heading: string | undefined, title: string | undefined): string | undefined {
  if (!heading || !title) return heading;
  return heading.replace(/\s+—\s+[^—]*[\u0600-\u06FF][^—]*$/, (ending) => {
    // Harakat tell the Arabic apart from the Urdu words around it.
    const arabic = (ending.match(/[\u0600-\u06FF]+/g) ?? []).filter((word) => /[\u064B-\u0652\u0670]/.test(word));
    return arabic.length > 0 && arabic.every((word) => plainArabic(title).includes(plainArabic(word))) ? "" : ending;
  });
}
