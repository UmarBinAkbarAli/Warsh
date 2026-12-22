// Placement grants access without a learner attempt. A failed submission
// can still have NOT_STARTED status, so check the attempt count as well.
export const submittedLesson = {
  status: { not: "SKIPPED_BY_PLACEMENT" },
  OR: [{ completed: true }, { attempts: { gt: 0 } }],
};
