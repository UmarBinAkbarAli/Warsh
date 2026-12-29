import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { getUserIdFromRequest } from "../../../../lib/auth";
import { wordDayIndex, wordForDay } from "../../../../lib/notificationPlan";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "unauthorized" }, { status: 401 });

  const words = await prisma.vocabularyWord.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true, arabic: true, arabicPlain: true, transliteration: true,
      translationEn: true, translationUr: true, wordType: true,
      rootLetters: true, chapterIntroduced: true, quranicExample: true, imageUrl: true,
    },
  });

  const word = wordForDay(words, wordDayIndex(new Date()));
  if (!word) return NextResponse.json({ data: null });

  const userWord = await prisma.userVocabularyWord.findUnique({
    where: { userId_wordId: { userId, wordId: word.id } },
    select: { repetitions: true, isFavorite: true },
  });

  return NextResponse.json({
    data: {
      ...word,
      inWordBank: userWord !== null,
      repetitions: userWord?.repetitions ?? 0,
      isFavorite: userWord?.isFavorite ?? false,
    },
  });
}
