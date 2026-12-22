import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { getUserIdFromRequest } from "../../../../../lib/auth";
import { get4amPKTBoundary } from "../../../../../lib/date";
import { applyStreakForActivity } from "../../../../../lib/streak";
import { getUserCourseState, PROGRESS_STATUS } from "../../../../../lib/course";
import { checkAndAwardAchievements } from "../../../../../lib/achievements";
import { getUserSubscriptionState, requiresSubscription } from "../../../../../lib/subscription";
import { calculateLessonScore } from "../../../../../lib/lessonScoring";
import { gradeChapterTest, isChapterTestContent, isChapterTestUnlocked } from "../../../../../lib/chapterTests";

interface Props {
  params: { id: string };
}

const completeSchema = z.object({
  exerciseResults: z.array(z.boolean()).max(200).optional().default([]),
  assessmentAnswers: z.array(z.object({
    questionId: z.string().min(1),
    selectedIndex: z.number().int().min(0).max(20),
  })).max(50).optional().default([]),
  phrasesCompleted: z.number().int().min(0).max(100).optional().default(0),
});

export async function POST(request: Request, { params }: Props) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", code: "unauthorized" }, { status: 401 });
  }

  // The client only reports what happened per exercise; scoring and pass/fail
  // are computed here so a modified client can't grant itself credit.
  const parsed = completeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "exerciseResults must be an array of booleans.", code: "bad_request" },
      { status: 400 },
    );
  }
  const { exerciseResults, assessmentAnswers, phrasesCompleted: validPhrasesCompleted } = parsed.data;

  const [lesson, subscriptionState] = await Promise.all([
    prisma.lesson.findUnique({ where: { id: params.id } }),
    getUserSubscriptionState(userId),
  ]);

  if (!subscriptionState) {
    return NextResponse.json({ error: "Unauthorized", code: "unauthorized" }, { status: 401 });
  }

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found", code: "not_found" }, { status: 404 });
  }

  if (requiresSubscription(subscriptionState)) {
    return NextResponse.json({ error: "Subscription required", code: "subscription_required" }, { status: 402 });
  }

  const { chapterStateById } = await getUserCourseState(userId);
  // Already satisfied before this completion: either the lesson was skipped,
  // or it was added after the learner finished the chapter. Either way this
  // completion does not finish the chapter a second time.
  const chapterWasSatisfied = chapterStateById.get(lesson.chapterId)?.isSatisfied ?? false;
  if (chapterStateById.get(lesson.chapterId)?.isLocked) {
    return NextResponse.json({ error: "Chapter is locked", code: "chapter_locked" }, { status: 403 });
  }


  if (!(await isChapterTestUnlocked(userId, lesson))) {
    return NextResponse.json({ error: "Complete the chapter lessons before taking the final test.", code: "chapter_test_locked" }, { status: 403 });
  }

  const isChapterTest = isChapterTestContent(lesson.content);
  let scoring: {
    passed: boolean;
    score: number;
    correctCount: number;
    totalScored: number;
    requiredCorrect: number;
  };
  try {
    scoring = isChapterTest
      ? gradeChapterTest(lesson.content, assessmentAnswers)
      : calculateLessonScore(exerciseResults);
  } catch {
    return NextResponse.json(
      { error: "Submit one valid answer for every chapter-test question.", code: "invalid_assessment_answers" },
      { status: 400 },
    );
  }
  const { passed, score, correctCount, totalScored, requiredCorrect } = scoring;
  if (!passed) {
    if (isChapterTest) {
      await prisma.progress.upsert({
        where: { userId_lessonId: { userId, lessonId: lesson.id } },
        create: {
          userId,
          lessonId: lesson.id,
          completed: false,
          status: PROGRESS_STATUS.NOT_STARTED,
          score,
          attempts: 1,
          xpEarned: 0,
        },
        update: {
          score,
          attempts: { increment: 1 },
        },
      });
    }
    return NextResponse.json({ data: { passed: false, score, correctCount, totalScored, requiredCorrect } });
  }

  const todayStart = get4amPKTBoundary();

  const [existingProgress, lessonsCompletedTodayBefore] = await Promise.all([
    prisma.progress.findUnique({ where: { userId_lessonId: { userId, lessonId: lesson.id } } }),
    prisma.progress.count({ where: { userId, status: PROGRESS_STATUS.COMPLETED, completedAt: { gte: todayStart } } }),
  ]);

  const existingStatus = existingProgress?.status || (existingProgress?.completed ? PROGRESS_STATUS.COMPLETED : PROGRESS_STATUS.NOT_STARTED);
  // A lesson skipped by placement has never been completed, so coming back to
  // it earns the reward like any first completion; only a real replay earns 0.
  const firstCompletion = existingStatus !== PROGRESS_STATUS.COMPLETED;
  const baseXp = lesson.xpReward;
  const perfectBonus = score === 100 && firstCompletion ? 5 : 0;
  const xpEarned = firstCompletion ? baseXp + perfectBonus : 0;

  // All progress/XP/streak/word-bank mutations for this completion run in a
  // single transaction so a mid-way failure can't leave partial state (e.g.
  // progress marked complete but the chapter bonus or seeded words missing).
  let dailyGoalXp = 0;
  let chapterBonusXp = 0;
  let chapterJustCompleted = false;
  let wordsAdded = 0;
  let newPhrasesSpoken = 0;
  let firstShadowRepeat = false;
  let firstSpokenLesson = false;

  await prisma.$transaction(async (tx: any) => {
    if (!existingProgress) {
      await tx.progress.create({
        data: {
          userId,
          lessonId: lesson.id,
          completed: true,
          status: PROGRESS_STATUS.COMPLETED,
          score,
          attempts: 1,
          xpEarned,
          completedAt: new Date()
        }
      });
    } else {
      await tx.progress.update({
        where: { id: existingProgress.id },
        data: {
          completed: true,
          status: PROGRESS_STATUS.COMPLETED,
          score,
          attempts: existingProgress.attempts + 1,
          xpEarned: existingProgress.xpEarned || xpEarned,
          completedAt: existingProgress.completed ? existingProgress.completedAt : new Date()
        }
      });
    }

    if (xpEarned > 0) {
      await tx.user.update({ where: { id: userId }, data: { xp: { increment: xpEarned } } });
    }

    await applyStreakForActivity(tx, userId, new Date());

    if (!firstCompletion) return;

    // Daily goal XP (5 XP on first lesson of the day)
    if (lessonsCompletedTodayBefore === 0) {
      dailyGoalXp = 5;
      await tx.user.update({ where: { id: userId }, data: { xp: { increment: 5 } } });
    }

    // Chapter completion bonus (50 XP when all lessons in chapter are done/skipped).
    // The count reads this transaction's own progress write, so it includes this lesson.
    const [totalInChapter, doneInChapter] = await Promise.all([
      tx.lesson.count({ where: { chapterId: lesson.chapterId } }),
      tx.progress.count({
        where: {
          userId,
          lesson: { chapterId: lesson.chapterId },
          status: { in: [PROGRESS_STATUS.COMPLETED, PROGRESS_STATUS.SKIPPED_BY_PLACEMENT] },
        },
      }),
    ]);

    // A lesson that was SKIPPED_BY_PLACEMENT already counted towards the
    // chapter, so finishing it cannot be what completes the chapter. Without
    // this, a lesson backfilled into a finished chapter (content:backfill-new-
    // lessons) paid the chapter bonus a second time and announced an unlock.
    const alreadyCounted = existingStatus === PROGRESS_STATUS.SKIPPED_BY_PLACEMENT;
    if (totalInChapter > 0 && doneInChapter === totalInChapter && !alreadyCounted && !chapterWasSatisfied) {
      chapterBonusXp = 50;
      chapterJustCompleted = true;
      await tx.user.update({ where: { id: userId }, data: { xp: { increment: 50 } } });
    }

    // Seed chapter vocabulary into the user's word bank. Core 500 words are
    // excluded: they carry chapterIntroduced = 1 only because the column is not
    // nullable, and they enter the bank through their own set-complete route.
    // Without the filter one Chapter 1 lesson banked 511 "words learned".
    const chapter = await tx.chapter.findUnique({
      where: { id: lesson.chapterId },
      select: { order: true },
    });
    if (chapter) {
      const chapterWords = await tx.vocabularyWord.findMany({
        where: { chapterIntroduced: chapter.order, coreSetNumber: null },
        select: { id: true },
      });
      if (chapterWords.length > 0) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const result = await tx.userVocabularyWord.createMany({
          data: chapterWords.map((w: { id: string }) => ({
            userId,
            wordId: w.id,
            nextReviewDate: tomorrow,
            easeFactor: 2.5,
            intervalDays: 1,
            repetitions: 0,
            isFavorite: false,
          })),
          skipDuplicates: true,
        });
        wordsAdded = result.count;
      }
    }

    // Increment phrasesSpoken if any SHADOW_REPEAT exercises were completed
    if (validPhrasesCompleted > 0) {
      const userBefore = await tx.user.findUnique({ where: { id: userId }, select: { phrasesSpoken: true } });
      const before = userBefore?.phrasesSpoken ?? 0;
      firstShadowRepeat = before === 0;
      firstSpokenLesson = lesson.template === "SPOKEN_PHRASES";
      await tx.user.update({ where: { id: userId }, data: { phrasesSpoken: { increment: validPhrasesCompleted } } });
      newPhrasesSpoken = before + validPhrasesCompleted;
    }
  });

  const [user, streak, completedCount] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.streak.findUnique({ where: { userId }, select: { currentStreak: true, longestStreak: true, streakFreezes: true, lastFreezeUsedAt: true } }),
    prisma.progress.count({ where: { userId, status: PROGRESS_STATUS.COMPLETED } }),
  ]);

  const newAchievements = await prisma.$transaction((tx) =>
    checkAndAwardAchievements(tx, {
      userId,
      completedLessonCount: completedCount,
      totalXp: user?.xp ?? 0,
      currentStreak: streak?.currentStreak ?? 0,
      chapterJustCompleted,
      phrasesSpoken: newPhrasesSpoken > 0 ? newPhrasesSpoken : undefined,
      firstShadowRepeat,
      firstSpokenLesson,
    })
  );

  const finalXp = newAchievements.length > 0
    ? (await prisma.user.findUnique({ where: { id: userId }, select: { xp: true } }))?.xp ?? user?.xp ?? 0
    : user?.xp ?? 0;
  const nextChapter = isChapterTest
    ? await prisma.chapter.findFirst({
        where: {
          order: { gt: (lesson.content as any)?.assessment?.chapter_order ?? 0 },
          status: "PUBLISHED",
        },
        orderBy: { order: "asc" },
        select: { id: true },
      })
    : null;

  return NextResponse.json({
    data: {
      passed: true,
      score,
      correctCount,
      totalScored,
      requiredCorrect,
      xpEarned,
      chapterBonusXp,
      chapterJustCompleted,
      dailyGoalXp,
      firstCompletion,
      dailyGoalMet: firstCompletion || lessonsCompletedTodayBefore > 0,
      streakCelebration: firstCompletion && lessonsCompletedTodayBefore === 0,
      // Lets the completion screen show "3 lessons today" instead of a streak
      // it has already celebrated once this streak day.
      lessonsCompletedToday: lessonsCompletedTodayBefore + (firstCompletion ? 1 : 0),
      totalXp: finalXp,
      newAchievements,
      streakUpdated: true,
      currentStreak: streak?.currentStreak ?? 0,
      longestStreak: streak?.longestStreak ?? 0,
      streakFreezes: streak?.streakFreezes ?? 0,
      phrasesSpoken: newPhrasesSpoken,
      wordsAdded,
      nextChapterId: nextChapter?.id ?? null,
    },
  });
}
