import type { Prisma } from '@prisma/client'
import prisma from '../../../lib/prisma'
import { decryptField } from '../../../lib/encryption'
import { ConflictError, NotFoundError, ValidationError } from '../../../errors/AppError'
import { publicFailedTests } from './programming-review.evidence'
import { requestProgrammingReviewAgent } from './ai-agent.client'
import { confirmedRequirements, requirementReviewStatus, reviewProblemText, validateRequirementReview } from './programming-requirements'
import { notifyUsers } from '../../notifications/notifications.service'
import { logger } from '../../../lib/logger'
import { readRequirementSubmission, updateRequirementSubmissions } from '../repositories/requirement-review.repository'

const finalAttempt = { status: { in: ['AUTO_SUBMITTED', 'GRADED', 'GRADING', 'PUBLISHED'] as const }, gradingPending: false, invalidatedAt: null }

export async function analyzeRequirementSubmission(id: string) {
  const submission = await readRequirementSubmission(id)
  if (!submission) throw new NotFoundError('Programming submission not found')
  if (submission.attempt.gradingPending || submission.attempt.invalidatedAt || !finalAttempt.status.in.includes(submission.attempt.status as typeof finalAttempt.status.in[number])) {
    throw new ConflictError('Bài thi chưa sẵn sàng để phân tích yêu cầu.')
  }
  const problem = { title: decryptField(submission.examQuestion.title), content: decryptField(submission.examQuestion.content) }
  if (submission.aiReview && typeof submission.aiReview === 'object' && !Array.isArray(submission.aiReview) && submission.aiReview.analysisVersion === 3) {
    return validateRequirementReview(submission.aiReview, confirmedRequirements(submission.examQuestion), submission.sourceCode, problem)
  }
  const requirements = confirmedRequirements(submission.examQuestion)
  const startedAt = new Date()
  const stale = new Date(Date.now() - 5 * 60_000)
  const claimed = await updateRequirementSubmissions({
    where: { id, OR: [{ aiReviewStatus: { in: ['PENDING', 'QUEUED_AUTO', 'FAILED', 'FLAGGED', 'UNCERTAIN', 'COMPLIANT', 'DONE'] } }, { aiReviewStatus: 'PROCESSING', aiReviewStartedAt: { lt: stale } }] },
    data: { aiReviewStatus: 'PROCESSING', aiReviewStartedAt: startedAt, aiReviewAttempts: { increment: 1 } },
  })
  if (!claimed.count) throw new ConflictError('AI đang phân tích bài này. Vui lòng tải lại sau.')
  try {
    if (!submission.sourceCode.trim() || submission.sourceCode.length > 20_000) throw new ValidationError('Mã nguồn rỗng hoặc vượt giới hạn phân tích AI.')
    const description = reviewProblemText(problem.content)
    if (description.length > 20_000 || problem.title.length > 1000) throw new ValidationError('Tiêu đề hoặc mô tả vượt giới hạn đọc đề của AI; cần giảng viên kiểm tra trực tiếp.')
    const failures = new Map<string, number>()
    for (const result of submission.testResults) if (result.status !== 'PASSED') failures.set(result.status, (failures.get(result.status) ?? 0) + 1)
    const response = await requestProgrammingReviewAgent({
      requirements, loopPolicy: submission.examQuestion.loopRequirement,
      questionTitle: problem.title,
      questionContent: description,
      language: submission.language, sourceCode: submission.sourceCode, submissionStatus: submission.status,
      passedTestCases: submission.passedTestCases, totalTestCases: submission.totalTestCases,
      failureStatuses: [...failures].map(([status, count]) => `${status}: ${count}`),
      compilerOutput: submission.compilerOutput?.slice(0, 1000) ?? null,
      publicTestFailures: publicFailedTests(submission.testResults),
    })
    const review = { ...validateRequirementReview(response, requirements, submission.sourceCode, problem), analysisVersion: 3 as const }
    const status = requirementReviewStatus(review)
    const saved = await updateRequirementSubmissions({
      where: { id, aiReviewStatus: 'PROCESSING', aiReviewStartedAt: startedAt, attempt: { ...finalAttempt, status: { in: [...finalAttempt.status.in] } } },
      data: { aiReview: review as Prisma.InputJsonValue, aiReviewStatus: status, aiReviewedAt: new Date(),
        aiReviewDecision: null, aiReviewDecisionNote: null, aiReviewDecidedBy: null, aiReviewDecidedAt: null,
        aiReviewViewedAt: null, aiReviewViewedBy: null },
    })
    if (!saved.count) throw new ConflictError('Bài làm hoặc phiên phân tích đã thay đổi. Vui lòng tải lại.')
    if (saved.count && status === 'FLAGGED') {
      const attempt = submission.attempt
      await notifyUsers([attempt.courseOffering.teacher.userId], 'Bài lập trình cần rà soát yêu cầu',
        `${attempt.student.user.fullName} · ${attempt.examSchedule.title}: AI phát hiện dấu hiệu chưa đáp ứng yêu cầu cách giải. Giảng viên cần xem bằng chứng; điểm không thay đổi.`,
        { link: `/teacher/courses/${attempt.courseOfferingId}/exams/${attempt.examSchedule.examId}/submissions?scheduleId=${attempt.examScheduleId}` })
        .catch(error => logger.warn('Requirement review notification failed', { submissionId: id, error: String(error) }))
    }
    return review
  } catch (error) {
    await updateRequirementSubmissions({ where: { id, aiReviewStatus: 'PROCESSING', aiReviewStartedAt: startedAt }, data: { aiReviewStatus: 'FAILED' } })
    throw error
  }
}

export async function processRequirementReviewQueue() {
  await prisma.programmingSubmission.updateMany({
    where: { aiReviewStatus: 'PROCESSING', aiReviewAttempts: { gte: 3 }, aiReviewStartedAt: { lt: new Date(Date.now() - 5 * 60_000) } },
    data: { aiReviewStatus: 'FAILED' },
  })
  const candidates = await prisma.programmingSubmission.findMany({
    where: {
      attempt: { ...finalAttempt, status: { in: [...finalAttempt.status.in] } }, status: { notIn: ['PENDING', 'COMPILING', 'RUNNING', 'SYSTEM_ERROR'] },
      examQuestion: { type: 'PROGRAMMING' },
      aiReviewAttempts: { lt: 3 },
      OR: [{ aiReviewStatus: 'QUEUED_AUTO' },
        { aiReviewStatus: 'PENDING', examQuestion: { OR: [{ loopRequirement: { not: null } }, { solutionRequirements: { not: null } }] } },
        { aiReviewStatus: 'FAILED', aiReviewStartedAt: { lt: new Date(Date.now() - 60_000) } },
        { aiReviewStatus: 'PROCESSING', aiReviewStartedAt: { lt: new Date(Date.now() - 5 * 60_000) } }],
    }, orderBy: { submittedAt: 'asc' }, take: 5,
    select: { id: true, attemptId: true, examQuestionId: true, submissionNo: true, examQuestion: { select: { loopRequirement: true, solutionRequirements: true } } },
  })
  for (const submission of candidates) {
    const newer = await prisma.programmingSubmission.count({ where: { attemptId: submission.attemptId, examQuestionId: submission.examQuestionId, submissionNo: { gt: submission.submissionNo } } })
    if (newer) {
      await prisma.programmingSubmission.updateMany({ where: { id: submission.id, aiReviewStatus: { in: ['PENDING', 'QUEUED_AUTO'] } }, data: { aiReviewStatus: 'SKIPPED' } })
      continue
    }
    await analyzeRequirementSubmission(submission.id).catch(error => logger.warn('Requirement analysis deferred', { submissionId: submission.id, error: String(error) }))
  }
}
