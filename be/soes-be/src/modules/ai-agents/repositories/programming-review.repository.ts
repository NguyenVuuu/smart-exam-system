import type { AttemptStatus } from '@prisma/client'
import prisma from '../../../lib/prisma'

export const reviewableSubmissionWhere = (teacherId: string, attemptId: string, examQuestionId: string) => ({
  attemptId, examQuestionId,
  attempt: {
    status: { in: ['AUTO_SUBMITTED', 'GRADED', 'GRADING', 'PUBLISHED'] as AttemptStatus[] },
    gradingPending: false,
    invalidatedAt: null,
    courseOffering: { teacherId },
  },
  examQuestion: { type: 'PROGRAMMING' as const },
})

export function findReviewableSubmission(teacherId: string, attemptId: string, examQuestionId: string) {
  return prisma.programmingSubmission.findFirst({
    where: reviewableSubmissionWhere(teacherId, attemptId, examQuestionId),
    orderBy: { submissionNo: 'desc' },
    select: {
      id: true, sourceCode: true, language: true, status: true,
      aiReview: true, aiReviewStatus: true, aiReviewedAt: true, aiReviewDecision: true,
      aiReviewDecisionNote: true, aiReviewViewedAt: true,
      passedTestCases: true, totalTestCases: true, compilerOutput: true,
      examQuestion: { select: { title: true, content: true, solutionRequirements: true, loopRequirement: true } },
      testResults: { select: {
        status: true, actualOutput: true, errorMessage: true,
        testCase: { select: { input: true, expectedOutput: true, isHidden: true } },
      } },
    },
  })
}
