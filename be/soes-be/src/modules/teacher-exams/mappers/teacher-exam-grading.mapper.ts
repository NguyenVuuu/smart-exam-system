import type { Prisma } from '@prisma/client'
import { decryptField } from '../../../lib/encryption'
import { readProgrammingEvidence } from '../services/programming-adjustment-evidence'
import type { ExamSubmissionDto } from '../dtos/teacher-exam-grading.dto'
import type { submissionInclude } from '../repositories/teacher-exam-grading.repository'

type SubmissionRow = Prisma.ExamAttemptGetPayload<{ include: typeof submissionInclude }>

export function toExamSubmissionDto(row: SubmissionRow): ExamSubmissionDto {
  const gradeAppeal = row.gradeAppeals[0]
  const latestSubmissionByQuestion = new Map<string, SubmissionRow['programmingSubmissions'][number]>()
  for (const submission of row.programmingSubmissions) {
    if (!latestSubmissionByQuestion.has(submission.examQuestionId)) latestSubmissionByQuestion.set(submission.examQuestionId, submission)
  }
  const reviews = [...latestSubmissionByQuestion.values()].filter(item => item.aiReviewStatus !== 'PENDING' || item.examQuestion?.solutionRequirements || item.examQuestion?.loopRequirement)
  const sections = new Map(row.examSchedule.exam.sections.map((section) => [section.id, {
    id: section.id, title: section.title, score: 0, maxScore: Number(section.targetPoints),
  }]))
  for (const answer of row.studentAnswers) {
    const section = answer.examQuestion.section
    if (!section) continue
    const current = sections.get(section.id) ?? {
      id: section.id, title: section.title, score: 0, maxScore: Number(section.targetPoints),
    }
    current.score += Number(answer.score ?? 0)
    sections.set(section.id, current)
  }
  const answerByQuestion = new Map(row.studentAnswers.map((answer) => [answer.examQuestionId, {
    questionId: answer.examQuestionId,
    selectedOptionIds: answer.selectedOptionIds,
    sourceCode: latestSubmissionByQuestion.get(answer.examQuestionId)?.sourceCode ?? answer.draftSourceCode,
    score: answer.score === null ? null : Number(answer.score),
  }]))
  for (const submission of latestSubmissionByQuestion.values()) {
    if (answerByQuestion.has(submission.examQuestionId)) continue
    answerByQuestion.set(submission.examQuestionId, {
      questionId: submission.examQuestionId,
      selectedOptionIds: [],
      sourceCode: submission.sourceCode,
      score: submission.score === null ? null : Number(submission.score),
    })
  }

  return {
    id: row.id, examId: row.examSchedule.examId, scheduleId: row.examScheduleId,
    attemptId: row.id, studentId: row.studentId, studentCode: row.student.studentCode,
    studentName: row.student.user.fullName, submittedAt: row.submittedAt,
    autoScore: row.autoScore === null ? null : Number(row.autoScore),
    manualScoreOverride: row.manualScore === null ? null : Number(row.manualScore),
    finalScore: row.totalScore === null ? null : Number(row.totalScore), status: row.status,
    endedBy: row.endedBy,
    proctorActionReason: row.status === 'INVALIDATED' ? row.invalidationReason : row.endedBy === 'PROCTOR' ? row.forceSubmitReason : null,
    violationCount: row._count.violations,
    aiRequirementReview: {
      flagged: reviews.filter(item => item.aiReviewStatus === 'FLAGGED' && !item.aiReviewDecision).length,
      uncertain: reviews.filter(item => item.aiReviewStatus === 'UNCERTAIN' && !item.aiReviewDecision).length,
      pending: reviews.filter(item => ['PENDING', 'QUEUED_AUTO', 'PROCESSING', 'FAILED'].includes(item.aiReviewStatus)).length,
      unviewed: reviews.filter(item => ['FLAGGED', 'UNCERTAIN'].includes(item.aiReviewStatus) && !item.aiReviewViewedAt && !item.aiReviewDecision).length,
    },
    violationsViewed: row._count.violations === 0 || row.violationsViewedAt !== null,
    violationsViewedAt: row.violationsViewedAt,
    isMakeup: row.examSchedule.makeupOfScheduleId !== null,
    regradeRequest: gradeAppeal ? {
      status: gradeAppeal.status,
      reason: gradeAppeal.reason,
      submittedAt: gradeAppeal.createdAt,
      resolution: gradeAppeal.teacherReply,
      resolvedAt: gradeAppeal.handledAt,
    } : undefined,
    scoreAdjustments: row.scoreAdjustments.map((adj) => ({
      programmingEvidence: readProgrammingEvidence(adj.programmingEvidence),
      id: adj.id,
      adjustmentType: adj.adjustmentType,
      previousScore: Number(adj.previousScore),
      newScore: Number(adj.newScore),
      reason: adj.reason,
      evidenceUrls: adj.evidenceUrls,
      adjustedBy: adj.adjustedBy.user.fullName,
      adjustedAt: adj.createdAt,
    })),
    sectionScores: [...sections.values()],
    answers: [...answerByQuestion.values()],
    codingResults: [...latestSubmissionByQuestion.values()].flatMap((submission) =>
      submission.testResults.map((result) => ({
        questionId: submission.examQuestionId,
        testCaseId: result.testCaseId,
        passed: result.status === 'PASSED',
        input: decryptField(result.testCase.input),
        expectedOutput: decryptField(result.testCase.expectedOutput),
        actualOutput: result.actualOutput,
        executionTimeMs: result.executionTimeMs ?? 0,
        memoryKb: result.memoryUsedKb ?? 0,
      })),
    ),
  }
}
