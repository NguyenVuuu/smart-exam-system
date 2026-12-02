ALTER TABLE "Question" ADD COLUMN "solutionRequirements" TEXT, ADD COLUMN "loopRequirement" TEXT;
ALTER TABLE "ExamQuestion" ADD COLUMN "solutionRequirements" TEXT, ADD COLUMN "loopRequirement" TEXT;
ALTER TABLE "ProgrammingSubmission"
  ADD COLUMN "aiReviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "aiReview" JSONB,
  ADD COLUMN "aiReviewAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "aiReviewStartedAt" TIMESTAMP(3),
  ADD COLUMN "aiReviewedAt" TIMESTAMP(3),
  ADD COLUMN "aiReviewDecision" TEXT,
  ADD COLUMN "aiReviewDecisionNote" TEXT,
  ADD COLUMN "aiReviewDecidedBy" TEXT,
  ADD COLUMN "aiReviewDecidedAt" TIMESTAMP(3);
CREATE INDEX "ProgrammingSubmission_aiReviewStatus_aiReviewStartedAt_idx" ON "ProgrammingSubmission"("aiReviewStatus", "aiReviewStartedAt");
