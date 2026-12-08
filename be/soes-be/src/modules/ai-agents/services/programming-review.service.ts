import { NotFoundError } from '../../../errors/AppError'
import prisma from '../../../lib/prisma'
import { decryptField } from '../../../lib/encryption'
import { writeAuditLog } from '../../audit-logs/audit-log.writer'
import { findReviewableSubmission } from '../repositories/programming-review.repository'
import { confirmedRequirements, validateRequirementReview } from './programming-requirements'
import { analyzeRequirementSubmission } from './requirement-review.workflow'
import { ConflictError } from '../../../errors/AppError'

export async function reviewProgrammingSubmission(
  teacherId: string, userId: string, attemptId: string, examQuestionId: string,
) {
  const submission = await findReviewableSubmission(teacherId, attemptId, examQuestionId)
  if (!submission) throw new NotFoundError('Programming submission not found')
  await writeAuditLog(prisma, {
    userId, action: 'REQUEST_AI_PROGRAMMING_REVIEW', entityType: 'ProgrammingSubmission', entityId: submission.id,
    metadata: { attemptId, examQuestionId },
  })
  return analyzeRequirementSubmission(submission.id)
}

export async function getProgrammingReview(teacherId: string, attemptId: string, examQuestionId: string) {
  const submission = await findReviewableSubmission(teacherId, attemptId, examQuestionId)
  if (!submission) throw new NotFoundError('Programming submission not found')
  const requirements = confirmedRequirements(submission.examQuestion)
  const review = submission.aiReview ? validateRequirementReview(submission.aiReview, requirements, submission.sourceCode,
    { title: decryptField(submission.examQuestion.title), content: decryptField(submission.examQuestion.content) }) : null
  return {
    requirements: [...requirements, ...(review?.detectedRequirements.map(item => item.text) ?? [])],
    status: !review && !requirements.length && submission.aiReviewStatus === 'PENDING' ? 'NOT_REQUESTED' : submission.aiReviewStatus,
    review,
    reviewedAt: submission.aiReviewedAt, decision: submission.aiReviewDecision, note: submission.aiReviewDecisionNote,
    viewedAt: submission.aiReviewViewedAt,
  }
}

export async function markProgrammingReviewViewed(teacherId: string, userId: string, input: {
  attemptId: string; examQuestionId: string; reviewedAt: string
}) {
  const submission = await findReviewableSubmission(teacherId, input.attemptId, input.examQuestionId)
  if (!submission) throw new NotFoundError('Programming submission not found')
  if (!submission.aiReview || !['FLAGGED', 'UNCERTAIN'].includes(submission.aiReviewStatus) ||
      submission.aiReviewedAt?.toISOString() !== input.reviewedAt) {
    throw new ConflictError('Cảnh báo AI đã thay đổi. Vui lòng tải lại và mở xem kết quả mới.')
  }
  if (!submission.aiReviewViewedAt) {
    await prisma.$transaction(async tx => {
      const saved = await tx.programmingSubmission.updateMany({
        where: { id: submission.id, aiReviewedAt: submission.aiReviewedAt,
          aiReviewStatus: { in: ['FLAGGED', 'UNCERTAIN'] }, aiReviewViewedAt: null },
        data: { aiReviewViewedAt: new Date(), aiReviewViewedBy: userId },
      })
      if (!saved.count) {
        const current = await tx.programmingSubmission.findUnique({ where: { id: submission.id }, select: { aiReviewedAt: true, aiReviewViewedAt: true } })
        if (!current?.aiReviewViewedAt || current.aiReviewedAt?.toISOString() !== input.reviewedAt) {
          throw new ConflictError('Cảnh báo AI đã thay đổi. Vui lòng tải lại và mở xem kết quả mới.')
        }
        return
      }
      await writeAuditLog(tx, { userId, action: 'VIEW_AI_REQUIREMENT_REVIEW', entityType: 'ProgrammingSubmission',
        entityId: submission.id, metadata: { reviewedAt: input.reviewedAt, attemptId: input.attemptId, examQuestionId: input.examQuestionId } })
    })
  }
  return getProgrammingReview(teacherId, input.attemptId, input.examQuestionId)
}

export async function decideProgrammingReview(teacherId: string, userId: string, input: {
  attemptId: string; examQuestionId: string; decision: 'CONFIRMED' | 'DISMISSED'; note: string
}) {
  const submission = await findReviewableSubmission(teacherId, input.attemptId, input.examQuestionId)
  if (!submission) throw new NotFoundError('Programming submission not found')
  if (!submission.aiReview || !['FLAGGED', 'UNCERTAIN'].includes(submission.aiReviewStatus)) throw new ConflictError('Bài này chưa có cảnh báo AI để xem xét.')
  await prisma.$transaction(async tx => {
    const saved = await tx.programmingSubmission.updateMany({
      where: { id: submission.id, aiReviewedAt: submission.aiReviewedAt },
      data: { aiReviewDecision: input.decision, aiReviewDecisionNote: input.note, aiReviewDecidedBy: userId, aiReviewDecidedAt: new Date() },
    })
    if (!saved.count) throw new ConflictError('Kết quả phân tích đã thay đổi. Vui lòng tải lại.')
    await writeAuditLog(tx, { userId, action: 'DECIDE_AI_REQUIREMENT_REVIEW', entityType: 'ProgrammingSubmission', entityId: submission.id,
      metadata: { decision: input.decision, note: input.note } })
  })
  return getProgrammingReview(teacherId, input.attemptId, input.examQuestionId)
}
