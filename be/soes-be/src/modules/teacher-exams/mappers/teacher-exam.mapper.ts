import type { Prisma } from '@prisma/client'
import type { TeacherExamDetailDto, TeacherExamDto } from '../dtos/teacher-exam.dto'
import type { examDetailInclude, examInclude } from '../repositories/teacher-exams.repository'
import type { ExamCapabilities } from '../types/teacher-exam.types'
import { decryptField, decryptNullable } from '../../../lib/encryption'
import { openExamOption } from '../../../lib/exam-option-secret'

type ExamRow = Prisma.ExamGetPayload<{ include: typeof examInclude }>
type ExamDetailRow = Prisma.ExamGetPayload<{ include: typeof examDetailInclude }>

export function examCapabilities(row: ExamRow, ownerId: string): ExamCapabilities {
  const owns = row.createdById === ownerId
  const editable = owns && row.status === 'DRAFT' && row.approvalStatus !== 'PENDING'
  const distributionCanReopen = row.schedules.every((schedule) =>
    schedule._count.attempts === 0
    && (schedule.status === 'DRAFT' || schedule.status === 'CANCELLED' || schedule.startTime > new Date()),
  )
  return {
    canEdit: editable,
    canDelete: editable && row._count.schedules === 0,
    canSubmitForApproval: owns && row.status === 'DRAFT' && row.approvalStatus !== 'PENDING' && row._count.examQuestions > 0,
    canSchedule: owns && row.type !== 'FINAL' && row.status === 'READY',
    canLock: owns && row.type !== 'FINAL' && row.status === 'READY'
      && row.schedules.some((schedule) => schedule.status !== 'CANCELLED'),
    canUnlock: owns && row.type !== 'FINAL' && row.status === 'LOCKED' && distributionCanReopen,
    canToggleStudentVisibility: owns && row.type !== 'FINAL' && ['READY', 'LOCKED'].includes(row.status),
    canCopy: owns, canArchive: owns && row.status !== 'DRAFT',
    ...(!editable && { lockReason: 'Exam is not editable in its current state' }),
  }
}

export function toTeacherExamDto(row: ExamRow, actorId: string): TeacherExamDto {
  return {
    id: row.id, title: row.title, description: row.description, type: row.type, format: row.format,
    creationMethod: row.creationMethod, status: row.status,
    studentVisibility: row.studentVisibility, approvalStatus: row.approvalStatus,
    defaultDurationMinutes: row.defaultDurationMinutes, totalPoints: Number(row.totalPoints),
    subject: { id: row.subject.id, code: row.subject.code, name: row.subject.name },
    semester: row.semester,
    creator: { id: row.createdBy.id, fullName: row.createdBy.user.fullName },
    reviewer: row.reviewedBy ? { id: row.reviewedBy.id, fullName: row.reviewedBy.user.fullName } : null,
    rejectionReason: row.rejectionReason, questionCount: row._count.examQuestions,
    scheduleCount: row._count.schedules, capabilities: examCapabilities(row, actorId),
    sections: row.sections.map((section) => ({
      id: section.id, title: section.title, description: section.description,
      type: section.type, targetPoints: Number(section.targetPoints), orderIndex: section.orderIndex,
    })),
    createdAt: row.createdAt, updatedAt: row.updatedAt,
    // Blockchain integrity fields
    contentHash: row.contentHash ?? null,
    blockchainTxHash: row.blockchainTxHash ?? null,
    blockchainAnchoredAt: row.blockchainAnchoredAt ?? null,
    etherscanUrl: row.blockchainTxHash
      ? `https://sepolia.etherscan.io/tx/${row.blockchainTxHash}`
      : null,
  }
}

export function toTeacherExamDetailDto(row: ExamDetailRow, actorId: string): TeacherExamDetailDto {
  return {
    ...toTeacherExamDto(row, actorId),
    questions: toExamQuestionsDto(row.examQuestions),
  }
}

export function toExamQuestionsDto(questions: ExamDetailRow['examQuestions']) {
  return questions.map((question) => ({
    id: question.id, sourceQuestionId: question.sourceQuestionId, sectionId: question.sectionId,
    title: decryptField(question.title), content: decryptField(question.content), explanation: decryptNullable(question.explanation), type: question.type,
    difficulty: question.difficulty, language: question.language,
    solutionRequirements: decryptNullable(question.solutionRequirements), loopRequirement: question.loopRequirement,
    points: Number(question.points), orderIndex: question.orderIndex,
    topics: question.topics.map((topic) => ({ id: topic.topicId, code: topic.code, name: topic.name })),
    options: question.options.map((option) => ({ id: option.id, ...openExamOption(option) })),
    programmingConfig: question.programmingConfig ? {
      timeLimitMs: question.programmingConfig.timeLimitMs,
      memoryLimitMb: Math.round(question.programmingConfig.memoryLimitKb / 1024),
      maxCodeSizeKb: question.programmingConfig.maxCodeSizeKb,
    } : null,
    testCases: question.programmingTests.map((test) => ({
      id: test.id, input: decryptField(test.input), expectedOutput: decryptField(test.expectedOutput),
      isHidden: test.isHidden,
    })),
  }))
}
