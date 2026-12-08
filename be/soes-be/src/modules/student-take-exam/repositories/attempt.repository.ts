import prisma from '../../../lib/prisma'
import { randomInt } from 'crypto'
import type { Prisma, ScreenShareStatus, WebcamStatus } from '@prisma/client'
import { writeAuditLog } from '../../audit-logs/audit-log.writer'
import { faceVerificationConfig } from '../../../config'
import { ForbiddenError } from '../../../errors/AppError'

export async function countAttemptsForSchedule(scheduleId: string, studentId: string) {
  return prisma.examAttempt.count({ where: { examScheduleId: scheduleId, studentId } })
}

export async function findActiveAttempt(scheduleId: string, studentId: string) {
  return prisma.examAttempt.findFirst({
    where: { examScheduleId: scheduleId, studentId, status: 'IN_PROGRESS' },
    orderBy: { attemptNo: 'desc' },
    select: { id: true, startedAt: true, deadlineAt: true },
  })
}

export async function findAttemptWithContent(
  attemptId: string,
  scheduleId: string,
  studentId: string,
) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      examScheduleId: true,
      studentId: true,
      startedAt: true,
      deadlineAt: true,
      status: true,
      examSchedule: {
        select: {
          title: true,
          durationMinutes: true,
          endTime: true,
          enableTabLock: true,
          enableWebcam: true,
          enableScreenMonitoring: true,
          requireFullscreen: true,
          blockCopyPaste: true,
          blockRightClick: true,
          exam: { select: { id: true } },
        },
      },
      attemptQuestions: {
        orderBy: { displayOrder: 'asc' },
        select: {
          displayOrder: true,
          examQuestionId: true,
          shuffledOptionIds: true,
          examQuestion: {
            select: {
              id: true,
              content: true,
              type: true,
              language: true,
              solutionRequirements: true,
              loopRequirement: true,
              points: true,
              programmingConfig: true,
              options: {
                orderBy: { orderIndex: 'asc' },
                select: { id: true, content: true },
              },
            },
          },
        },
      },
      studentAnswers: {
        select: { examQuestionId: true, selectedOptionIds: true, draftSourceCode: true },
      },
    },
  })
  if (!attempt || attempt.examScheduleId !== scheduleId || attempt.studentId !== studentId) {
    return null
  }
  return {
    attempt,
    pointsMap: new Map(
      attempt.attemptQuestions.map(({ examQuestion }) => [examQuestion.id, Number(examQuestion.points)]),
    ),
    answerMap: new Map(
      attempt.studentAnswers.map((answer) => [answer.examQuestionId, answer]),
    ),
  }
}

export interface CreateAttemptInput {
  scheduleId: string
  examId: string
  courseOfferingId: string
  studentId: string
  startedAt: Date
  deadlineAt: Date
  attemptNo: number
  shuffleQuestions: boolean
  shuffleOptions: boolean
  randomQuestionCount: number | null
  ipAddress: string
  deviceInfo: string
  actorUserId: string
  webcamStatus: WebcamStatus
  screenShareStatus: ScreenShareStatus
  faceVerificationId?: string
}

async function consumeFaceGrant(tx: Prisma.TransactionClient, faceVerificationId: string | undefined, scheduleId: string, studentId: string, attemptId: string, actorUserId: string) {
  if (!faceVerificationConfig.enabled) return
  if (!faceVerificationId) throw new ForbiddenError('Face verification is required before entering the exam')
  const now = new Date()
  const previousAttempt = await tx.examAttempt.findFirst({
    where: { examScheduleId: scheduleId, studentId,
      OR: [{ submittedAt: { not: null } }, { deadlineAt: { lte: now } }] },
    orderBy: { attemptNo: 'desc' }, select: { submittedAt: true, deadlineAt: true },
  })
  const windowStart = previousAttempt ? previousAttempt.submittedAt ?? previousAttempt.deadlineAt : null
  const claimed = await tx.faceVerificationSession.updateMany({
    where: { id: faceVerificationId, studentId, examScheduleId: scheduleId, purpose: 'EXAM_ENTRY',
      status: { in: ['PASSED', 'MANUAL_APPROVED'] }, grantExpiresAt: { gt: now },
      ...(windowStart ? { createdAt: { gt: windowStart } } : {}) },
    data: { status: 'CONSUMED', consumedAt: new Date(), attemptId },
  })
  if (!claimed.count) throw new ForbiddenError('Face verification has expired or was already used')
  await writeAuditLog(tx, { userId: actorUserId, action: 'FACE_ENTRY_CONSUMED', entityType: 'ExamAttempt', entityId: attemptId,
    metadata: { faceVerificationId, scheduleId, studentId } })
}

export async function consumeResumeFaceGrant(faceVerificationId: string | undefined, scheduleId: string, studentId: string, attemptId: string, actorUserId: string) {
  if (!faceVerificationConfig.enabled) return
  await prisma.$transaction((tx) => consumeFaceGrant(tx, faceVerificationId, scheduleId, studentId, attemptId, actorUserId))
}

export async function consumeFaceContentGrant(scheduleId: string, studentId: string, attemptId: string, faceVerificationId?: string) {
  if (!faceVerificationConfig.enabled) return
  if (!faceVerificationId) throw new ForbiddenError('Face verification is required before viewing the exam')
  const grant = await prisma.faceVerificationSession.findFirst({
    where: { studentId, examScheduleId: scheduleId, attemptId, status: 'CONSUMED' },
    select: { id: true },
    orderBy: { consumedAt: 'desc' },
  })
  if (grant?.id !== faceVerificationId) throw new ForbiddenError('Face verification is required before viewing the exam')
  const claimed = await prisma.faceVerificationSession.updateMany({
    where: { id: faceVerificationId, studentId, examScheduleId: scheduleId, attemptId,
      status: 'CONSUMED', contentAccessedAt: null, grantExpiresAt: { gt: new Date() } },
    data: { contentAccessedAt: new Date() },
  })
  if (!claimed.count) throw new ForbiddenError('Face verification was already used to open the exam')
}

export async function assertOpenFaceEntry(scheduleId: string, studentId: string, attemptId: string, faceVerificationId?: string) {
  if (!faceVerificationConfig.enabled) return
  if (!faceVerificationId) throw new ForbiddenError('Face verification is required for this exam session')
  const latest = await prisma.faceVerificationSession.findFirst({
    where: { studentId, examScheduleId: scheduleId, attemptId, status: 'CONSUMED' },
    select: { id: true, contentAccessedAt: true },
    orderBy: { consumedAt: 'desc' },
  })
  if (latest?.id !== faceVerificationId || !latest.contentAccessedAt) {
    throw new ForbiddenError('Face verification is required for this exam session')
  }
}

async function closeExamSession(transaction: Prisma.TransactionClient, attemptId: string) {
  await transaction.examSession.updateMany({
    where: { attemptId },
    data: { isOnline: false },
  })
  await transaction.examSession.updateMany({
    where: { attemptId, webcamStatus: 'ACTIVE' },
    data: { webcamStatus: 'DISCONNECTED' },
  })
  await transaction.examSession.updateMany({
    where: { attemptId, screenShareStatus: 'ACTIVE' },
    data: { screenShareStatus: 'STOPPED' },
  })
}

function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const target = randomInt(index + 1)
    ;[result[index], result[target]] = [result[target], result[index]]
  }
  return result
}

export async function createAttemptSafe(input: CreateAttemptInput) {
  const questions = await prisma.examQuestion.findMany({
    where: { examId: input.examId },
    orderBy: { orderIndex: 'asc' },
    select: { id: true, options: { orderBy: { orderIndex: 'asc' }, select: { id: true } } },
  })
  const ordered = input.shuffleQuestions ? shuffled(questions) : questions
  const selected = input.randomQuestionCount ? ordered.slice(0, input.randomQuestionCount) : ordered
  const attemptQuestions = selected.map((question, index) => ({
    examQuestionId: question.id,
    displayOrder: index + 1,
    shuffledOptionIds: input.shuffleOptions ? shuffled(question.options.map((option) => option.id))
      : question.options.map((option) => option.id),
  }))
  return prisma.$transaction(async (transaction) => {
    const attempt = await transaction.examAttempt.create({
      data: {
        examScheduleId: input.scheduleId,
        courseOfferingId: input.courseOfferingId,
        studentId: input.studentId,
        attemptNo: input.attemptNo,
        startedAt: input.startedAt,
        deadlineAt: input.deadlineAt,
        lastSavedAt: input.startedAt,
        status: 'IN_PROGRESS',
      },
      select: { id: true, startedAt: true, deadlineAt: true },
    })
    await consumeFaceGrant(transaction, input.faceVerificationId, input.scheduleId, input.studentId, attempt.id, input.actorUserId)
    const locked = await transaction.exam.updateMany({
      where: { id: input.examId, status: 'READY' },
      data: { status: 'LOCKED' },
    })
    if (locked.count) {
      await writeAuditLog(transaction, {
        userId: input.actorUserId,
        action: 'AUTO_LOCK_EXAM_DISTRIBUTION',
        entityType: 'Exam',
        entityId: input.examId,
        metadata: { scheduleId: input.scheduleId, attemptId: attempt.id },
      })
    }
    await transaction.examSession.create({
      data: {
        attemptId: attempt.id,
        lastHeartbeat: input.startedAt,
        isOnline: true,
        ipAddress: input.ipAddress,
        deviceInfo: input.deviceInfo,
        webcamStatus: input.webcamStatus,
        lastWebcamHeartbeatAt: input.webcamStatus === 'ACTIVE' ? input.startedAt : null,
        screenShareStatus: input.screenShareStatus,
        lastScreenHeartbeatAt: input.screenShareStatus === 'ACTIVE' ? input.startedAt : null,
      },
    })
    if (attemptQuestions.length) {
      await transaction.examAttemptQuestion.createMany({
        data: attemptQuestions.map((question) => ({ ...question, attemptId: attempt.id })),
      })
    }
    return attempt
  }, { timeout: 15_000 })
}

export async function submitAttempt(
  attemptId: string,
  scheduleId: string,
  studentId: string,
  submittedAt: Date,
) {
  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.examAttempt.updateMany({
      where: {
        id: attemptId,
        examScheduleId: scheduleId,
        studentId,
        status: 'IN_PROGRESS',
        deadlineAt: { gt: submittedAt },
      },
      data: { status: 'SUBMITTED', submittedAt, endedBy: 'STUDENT', gradingPending: true },
    })
    if (updated.count > 0) await closeExamSession(transaction, attemptId)
    return updated
  })
}

export async function autoSubmitAttemptWithAudit(attemptId: string, submittedAt: Date) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.examAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        status: true,
        deadlineAt: true,
        examScheduleId: true,
        studentId: true,
        student: { select: { userId: true } },
      },
    })

    if (!attempt || attempt.status !== 'IN_PROGRESS' || attempt.deadlineAt > submittedAt) {
      return null
    }

    const updated = await tx.examAttempt.updateMany({
      where: {
        id: attemptId,
        status: 'IN_PROGRESS',
        deadlineAt: { lte: submittedAt },
      },
      data: {
        status: 'AUTO_SUBMITTED',
        gradingPending: true,
        endedBy: 'TIMEOUT',
        submittedAt,
        version: { increment: 1 },
      },
    })

    if (updated.count === 0) return null

    await closeExamSession(tx, attemptId)

    await writeAuditLog(tx, {
      userId: attempt.student.userId,
      action: 'AUTO_SUBMIT_EXAM_ATTEMPT',
      entityType: 'ExamAttempt',
      entityId: attempt.id,
      metadata: {
        examScheduleId: attempt.examScheduleId,
        studentId: attempt.studentId,
        deadlineAt: attempt.deadlineAt.toISOString(),
        submittedAt: submittedAt.toISOString(),
        reason: 'TIMEOUT',
      },
    })

    return {
      attemptId: attempt.id,
      scheduleId: attempt.examScheduleId,
      submittedAt,
    }
  })
}

export async function findExpiredInProgressAttemptIds(now: Date, limit = 50) {
  return prisma.examAttempt.findMany({
    where: {
      status: 'IN_PROGRESS',
      deadlineAt: { lte: now },
    },
    orderBy: { deadlineAt: 'asc' },
    take: limit,
    select: { id: true },
  })
}

export async function findAttemptIdentity(attemptId: string) {
  return prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: { examScheduleId: true, studentId: true, status: true, deadlineAt: true },
  })
}

export async function findAttemptStatus(attemptId: string, scheduleId: string, studentId: string) {
  return prisma.examAttempt.findFirst({
    where: {
      id: attemptId,
      studentId,
      examSchedule: {
        OR: [
          { id: scheduleId },
          { makeupOfScheduleId: scheduleId },
        ],
      },
    },
    select: {
      id: true,
      status: true,
      startedAt: true,
      deadlineAt: true,
      submittedAt: true,
      endedBy: true,
      invalidationReason: true,
      forceSubmitReason: true,
      lastSavedAt: true,
      examSession: { select: { lastHeartbeat: true, webcamStatus: true, screenShareStatus: true } },
      _count: { select: { studentAnswers: true, attemptQuestions: true } },
    },
  })
}

export async function findAttemptResult(attemptId: string, scheduleId: string, studentId: string) {
  return prisma.examAttempt.findFirst({
    where: {
      id: attemptId,
      studentId,
      // Cho phép mở bằng ca gốc khi attempt thực tế thuộc ca dự phòng của ca đó.
      examSchedule: {
        OR: [
          { id: scheduleId },
          { makeupOfScheduleId: scheduleId },
        ],
      },
    },
    select: {
      id: true,
      status: true,
      deadlineAt: true,
      totalScore: true,
      autoScore: true,
      manualScore: true,
      submittedAt: true,
      endedBy: true,
      attemptQuestions: {
        orderBy: { displayOrder: 'asc' },
        select: {
          displayOrder: true,
          shuffledOptionIds: true,
          examQuestion: {
            select: {
              id: true,
              content: true,
              explanation: true,
              type: true,
              language: true,
              points: true,
              options: {
                orderBy: { orderIndex: 'asc' },
                select: { id: true, content: true, isCorrect: true },
              },
            },
          },
        },
      },
      studentAnswers: {
        select: {
          examQuestionId: true,
          selectedOptionIds: true,
          draftSourceCode: true,
          score: true,
          isCorrect: true,
        },
      },
      examSchedule: {
        select: {
          endTime: true,
          resultReleaseMode: true,
          resultReleaseAt: true,
          resultsPublishedAt: true,
          reviewPolicy: true,
          makeupOfSchedule: {
            select: {
              resultReleaseMode: true,
              resultReleaseAt: true,
              resultsPublishedAt: true,
            },
          },
        },
      },
      scoreAdjustments: {
        orderBy: { createdAt: 'asc' as const },
        select: {
          id: true,
          adjustmentType: true,
          previousScore: true,
          newScore: true,
          reason: true,
          evidenceUrls: true,
          programmingEvidence: true,
          violationIds: true,
          createdAt: true,
          adjustedBy: { select: { user: { select: { fullName: true } } } },
        },
      },
    },
  })
}
