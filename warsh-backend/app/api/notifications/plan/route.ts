import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { getUserIdFromRequest } from "../../../../lib/auth";
import { getUserCourseState } from "../../../../lib/course";
import { PLAN_DAYS, lessonWord, wordDayIndex, wordForDay } from "../../../../lib/notificationPlan";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "unauthorized" }, { status: 401 });

  const [course, words] = await Promise.all([
    getUserCourseState(userId),
    prisma.vocabularyWord.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { sortOrder: "asc" },
      select: { id: true, arabic: true, frequencyInQuran: true, quranicExample: true },
    }),
  ]);

  // The same lesson the Learn tab offers next.
  const chapter = course.chapters.find(({ id }) => {
    const state = course.chapterStateById.get(id);
    return !state?.isLocked && !state?.isCompleted && !state?.isSkippedByPlacement;
  });
  const next = chapter?.lessons.find(
    ({ id }) => !course.completedLessonIds.has(id) && !course.skippedLessonIds.has(id),
  );
  const lesson = next
    ? await prisma.lesson.findUnique({ where: { id: next.id }, select: { content: true } })
    : null;

  const today = wordDayIndex(new Date());
  return NextResponse.json({
    data: {
      lessonWord: lesson ? lessonWord(lesson.content) : null,
      words: Array.from({ length: PLAN_DAYS }, (_, i) => {
        const word = wordForDay(words, today + i);
        return word && { dayIndex: today + i, id: word.id, arabic: word.arabic, count: word.frequencyInQuran };
      }).filter(Boolean),
    },
  });
}
