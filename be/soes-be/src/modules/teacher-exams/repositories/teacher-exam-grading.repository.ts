import type { Prisma } from '@prisma/client'
import prisma from '../../../lib/prisma'
import { writeAuditLog } from '../../audit-logs/audit-log.writer'
import { findSubmissionPage } from './submission-page.repository'
import { captureProgrammingEvidence, type ProgrammingEvidenceSelection } from '../services/programming-adjustment-evidence'

/** Tìm ca dự phòng đang còn chạy (chưa kết thúc) của ca gốc */
export const findActiveMakeupSchedule = (sourceScheduleId: string) =>
  prisma.examSchedule.findFirst({
    where: {
      makeupOfScheduleId: sourceScheduleId,
      status: { in: ['DRAFT', 'SCHEDULED', 'OPEN'] },
    },
    select: { id: true, title: true, status: true, startTime: true, endTime: true },
  })

export const findProgrammingEvidenceAccess = (teacherId: string, examId: string, scheduleId: string, attemptId: string) =>
  prisma.examAttempt.findFirst({
    where: { id: attemptId, courseOffering: { teacherId },
      examSchedule: { examId, ...gradingAccess(teacherId), OR: [{ id: scheduleId }, { makeupOfScheduleId: scheduleId }, { makeupSchedules: { some: { id: scheduleId } } }] } },
    select: { id: true },
  })

export const submissionInclude = {
  student: { include: { user: { select: { fullName: true } } } },
  examSchedule: {
    select: {
      examId: true,
      id: true,
      title: true,
      makeupOfScheduleId: true,
      exam: { select: { sections: { orderBy: { orderIndex: 'asc' as const } } } },
    },
  },
  studentAnswers: {
    include: { examQuestion: { include: { section: true } } },
    orderBy: { examQuestion: { orderIndex: 'asc' as const } },
  },
  programmingSubmissions: {
    include: { testResults: { include: { testCase: true } }, examQuestion: { select: { solutionRequirements: true, loopRequirement: true } } },
    orderBy: { submissionNo: 'desc' as const },
  },
  gradeAppeals: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
  },
  scoreAdjustments: {
    orderBy: { createdAt: 'desc' as const },
    include: { adjustedBy: { select: { id: true, user: { select: { fullName: true } } } } },
  },
  _count: { select: { violations: true } },
} 

const scheduleCourseAccess = (teacherId: string): Prisma.ExamScheduleCourseWhereInput => ({
  OR: [
    { courseOffering: { teacherId } },
    { examSchedule: { exam: { createdById: teacherId, type: { not: 'FINAL' } } } },
  ],
})

const violationScheduleCourseAccess = (teacherId: string): Prisma.ExamScheduleCourseWhereInput => ({
  OR: [
    { courseOffering: { teacherId } },
    { proctors: { some: { teacherId } } },
    { examSchedule: { exam: { createdById: teacherId, type: { not: 'FINAL' } } } },
  ],
})

const gradingAccess = (teacherId: string): Prisma.ExamScheduleWhereInput => ({
  scheduleCourses: { some: scheduleCourseAccess(teacherId) },
})

const violationAccess = (teacherId: string): Prisma.ExamScheduleWhereInput => ({
  scheduleCourses: { some: violationScheduleCourseAccess(teacherId) },
})

async function hasCourseProctorAccess(
  tx: Prisma.TransactionClient, teacherId: string, scheduleId: string, courseOfferingId: string,
) {
  const assignment = await tx.examScheduleCourse.findFirst({
    where: { examScheduleId: scheduleId, courseOfferingId, ...violationScheduleCourseAccess(teacherId) },
    select: { id: true },
  })
  return Boolean(assignment)
}

export const findScheduleAccess = (teacherId: string, examId: string, scheduleId: string) =>
  prisma.examSchedule.findFirst({
    where: {
      id: scheduleId,
      // Ca dự phòng có examId khác ca gốc — chỉ cần kiểm tra examId hoặc ca gốc khớp examId
      OR: [
        { examId },
        { makeupOfSchedule: { examId } },
      ],
      ...gradingAccess(teacherId),
    },
    select: {
      id: true, status: true, startTime: true, endTime: true,
      resultReleaseMode: true, resultReleaseAt: true, resultsPublishedAt: true,
      exam: { select: { title: true, totalPoints: true } },
      scheduleCourses: {
        where: scheduleCourseAccess(teacherId),
        select: { courseOfferingId: true },
      },
    },
  })

export const findViolationScheduleAccess = (teacherId: string, examId: string, scheduleId: string) =>
  prisma.examSchedule.findFirst({
    where: { id: scheduleId, examId, ...violationAccess(teacherId) },
    select: {
      id: true,
      enableScreenMonitoring: true,
      scheduleCourses: {
        where: violationScheduleCourseAccess(teacherId),
        select: { courseOfferingId: true },
      },
    },
  })

export const findViolationScheduleAccessBySchedule = (teacherId: string, scheduleId: string) =>
  prisma.examSchedule.findFirst({
    where: { id: scheduleId, ...violationAccess(teacherId) },
    select: {
      id: true,
      examId: true,
      title: true,
      startTime: true,
      endTime: true,
      enableScreenMonitoring: true,
      scheduleCourses: {
        where: violationScheduleCourseAccess(teacherId),
        select: { courseOfferingId: true },
      },
    },
  })

export const findViolationEvidenceForTeacher = (teacherId: string, scheduleId: string, violationId: string, evidenceId: string) =>
  prisma.violationEvidence.findFirst({
    where: {
      id: evidenceId,
      violation: {
        id: violationId,
        attempt: {
          examSchedule: { id: scheduleId, ...violationAccess(teacherId) },
        },
      },
    },
    select: { id: true, objectName: true, storageProvider: true, contentType: true, fileName: true },
  })

export const findAttemptAccessForLiveProctoring = (teacherId: string, attemptId: string) =>
  prisma.examAttempt.findFirst({
    where: {
      id: attemptId,
      status: 'IN_PROGRESS',
      deadlineAt: { gt: new Date() },
      examSchedule: violationAccess(teacherId),
    },
    select: {
      id: true,
      examScheduleId: true,
      examSchedule: { select: { enableWebcam: true, enableScreenMonitoring: true, proctoringStoragePath: true } },
      studentId: true,
      student: { select: { studentCode: true, user: { select: { fullName: true } } } },
    },
  })

export const findAttemptForManualEvidence = findAttemptAccessForLiveProctoring

export function createManualProctorViolation(input: {
  attemptId: string
  teacherUserId: string
  violationType: 'PROCTOR_WEBCAM_CAPTURE' | 'PROCTOR_SCREEN_CAPTURE'
  description?: string | null
  detectedAt: Date
}) {
  return prisma.violation.create({
    data: {
      attemptId: input.attemptId,
      violationType: input.violationType,
      source: 'PROCTOR',
      severity: 'MEDIUM',
      detectedBy: 'PROCTOR',
      detectedById: input.teacherUserId,
      detectedAt: input.detectedAt,
      endedAt: input.detectedAt,
      durationSeconds: 0,
      description: input.description ?? null,
    },
      select: {
        id: true,
        violationType: true,
        severity: true,
        reviewStatus: true,
        reviewNote: true,
        reviewedAt: true,
        detectedAt: true,
        endedAt: true,
        durationSeconds: true,
    },
  })
}

export async function addManualViolationEvidence(input: {
  violationId: string
  teacherUserId: string
  evidenceType: 'WEBCAM_IMAGE' | 'SCREEN_IMAGE'
  evidences: Array<{
    bucket: string
    objectName: string
    storagePath: string
    fileName: string
    contentType: string
    fileSize?: number
    storageProvider: 'LOCAL' | 'S3'
  }>
}) {
  if (input.evidences.length === 0) return

  await prisma.violationEvidence.createMany({
    data: input.evidences.map((evidence) => ({
      violationId: input.violationId,
      capturedById: input.teacherUserId,
      evidenceType: input.evidenceType,
      storageProvider: evidence.storageProvider,
      bucket: evidence.bucket,
      objectName: evidence.objectName,
      storagePath: evidence.storagePath,
      fileName: evidence.fileName,
      contentType: evidence.contentType,
      fileSize: evidence.fileSize,
    })),
  })
}

async function ensureZeroAttemptsForAbsentees(scheduleId: string, courseOfferingIds: string[]) {
  const schedule = await prisma.examSchedule.findUnique({
    where: { id: scheduleId },
    select: {
      id: true, examId: true, endTime: true,
      // Ca dự phòng có targetStudents — không tạo phantom attempt, chỉ SV whitelist mới được thi
      makeupOfScheduleId: true,
      targetStudents: { select: { studentId: true } },
    },
  })
  if (!schedule) return
  // Ca dự phòng: không tạo phantom attempt cho người không được phép thi
  if (schedule.makeupOfScheduleId) return

  const enrollments = await prisma.enrollment.findMany({
    where: { courseOfferingId: { in: courseOfferingIds } },
    select: { studentId: true, courseOfferingId: true },
  })
  if (!enrollments.length) return

  const existing = await prisma.examAttempt.findMany({
    where: {
      examScheduleId: scheduleId,
      studentId: { in: enrollments.map((item) => item.studentId) },
    },
    select: { studentId: true },
  })
  const existingStudentIds = new Set(existing.map((item) => item.studentId))
  const missing = enrollments.filter((item) => !existingStudentIds.has(item.studentId))
  if (!missing.length) return

  await prisma.examAttempt.createMany({
    data: missing.map((item) => ({
      examScheduleId: scheduleId,
      courseOfferingId: item.courseOfferingId,
      studentId: item.studentId,
      attemptNo: 1,
      startedAt: schedule.endTime,
      deadlineAt: schedule.endTime,
      submittedAt: null,
      endedBy: 'SYSTEM',
      status: 'GRADED',
      autoScore: 0,
      totalScore: 0,
      manualScore: 0,
      lastSavedAt: schedule.endTime,
    })),
    skipDuplicates: true,
  })
}

export async function listSubmissions(scheduleId: string, courseOfferingIds: string[], page: number, pageSize: number) {
  await ensureZeroAttemptsForAbsentees(scheduleId, courseOfferingIds)
  const { total, ids } = await findSubmissionPage(scheduleId, courseOfferingIds, page, pageSize)
  if (!ids.length) return [total, []] as const
  const submissions = await prisma.examAttempt.findMany({
    where: {
      id: { in: ids }, courseOfferingId: { in: courseOfferingIds }, status: { not: 'IN_PROGRESS' },
      examSchedule: { OR: [{ id: scheduleId }, { makeupOfScheduleId: scheduleId }] },
    },
    include: submissionInclude,
  })
  const byId = new Map(submissions.map(row => [row.id, row]))
  return [total, ids.flatMap(id => {
    const submission = byId.get(id)
    return submission ? [submission] : []
  })] as const
}

export function listViolations(
  scheduleId: string,
  courseOfferingIds: string[],
  page: number,
  pageSize: number,
  filters: {
    keyword?: string
    studentId?: string
    violationType?: Prisma.ViolationWhereInput['violationType']
  } = {},
) {
  const where: Prisma.ViolationWhereInput = {
    attempt: {
      examScheduleId: scheduleId,
      courseOfferingId: { in: courseOfferingIds },
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.keyword ? {
        student: {
          OR: [
            { studentCode: { contains: filters.keyword, mode: 'insensitive' } },
            { user: { fullName: { contains: filters.keyword, mode: 'insensitive' } } },
          ],
        },
      } : {}),
    },
    ...(filters.violationType ? { violationType: filters.violationType } : {}),
  }
  return Promise.all([
    prisma.violation.count({ where }),
    prisma.violation.findMany({
      where,
      include: {
        evidences: {
          orderBy: { capturedAt: 'asc' },
          take: 1,
          select: { id: true, objectName: true, storageProvider: true },
        },
        attempt: { include: { student: { include: { user: { select: { fullName: true } } } } } },
      },
      skip: (page - 1) * pageSize, take: pageSize,
      orderBy: { detectedAt: 'desc' },
    }),
  ])
}

export function listProctoringSessions(scheduleId: string, courseOfferingIds: string[]) {
  return prisma.examAttempt.findMany({
    where: {
      examScheduleId: scheduleId,
      courseOfferingId: { in: courseOfferingIds },
    },
    select: {
      id: true,
      status: true,
      endedBy: true,
      deadlineAt: true,
      lastSavedAt: true,
      student: {
        select: {
          id: true,
          studentCode: true,
          user: { select: { fullName: true } },
        },
      },
      examSession: {
        select: {
          ipAddress: true,
          lastHeartbeat: true,
          isOnline: true,
          webcamStatus: true,
          lastWebcamHeartbeatAt: true,
          screenShareStatus: true,
          lastScreenHeartbeatAt: true,
        },
      },
      _count: { select: { violations: { where: { reviewStatus: { not: 'DISMISSED' } } }, studentAnswers: true, attemptQuestions: true } },
      violations: {
        where: { reviewStatus: { not: 'DISMISSED' } },
        orderBy: { detectedAt: 'desc' },
        take: 1,
        select: {
          violationType: true,
          detectedAt: true,
          endedAt: true,
          durationSeconds: true,
          description: true,
        },
      },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  })
}

export function listAttemptIpWarningCounts(attemptIds: string[]) {
  return prisma.violation.groupBy({
    by: ['attemptId'], where: { attemptId: { in: attemptIds },
      violationType: { in: ['IP_CHANGED', 'SHARED_IP'] }, reviewStatus: { not: 'DISMISSED' } },
    _count: { _all: true },
  })
}

export function findGradeAppealByAttempt(attemptId: string) {
  return prisma.gradeAppeal.findFirst({
    where: { attemptId },
    select: { id: true, status: true, studentId: true, student: { select: { userId: true } } },
  })
}

export function markAttemptViolationsViewed(input: {
  teacherId: string
  userId: string
  examId: string
  scheduleId: string
  attemptId: string
}) {
  return prisma.examAttempt.updateMany({
    where: {
      id: input.attemptId,
      // Attempt có thể thuộc ca gốc hoặc ca dự phòng của ca gốc
      examSchedule: {
        OR: [
          { id: input.scheduleId },
          { makeupOfScheduleId: input.scheduleId },
        ],
        ...gradingAccess(input.teacherId),
      },
      courseOffering: { teacherId: input.teacherId },
      violations: { some: {} },
    },
    data: {
      violationsViewedAt: new Date(),
      violationsViewedById: input.userId,
      version: { increment: 1 },
    },
  })
}

export function updateViolationReview(input: {
  teacherId: string
  userId: string
  examId: string
  scheduleId: string
  violationId: string
  reviewStatus: 'PENDING' | 'REVIEWED' | 'CONFIRMED' | 'DISMISSED' | 'WARNED' | 'FORCE_SUBMITTED' | 'INVALIDATED'
  reviewNote?: string | null
}) {
  return prisma.$transaction(async (tx) => {
    const violation = await tx.violation.findFirst({
      where: {
        id: input.violationId,
        attempt: {
          examScheduleId: input.scheduleId,
          examSchedule: { examId: input.examId, ...violationAccess(input.teacherId) },
        },
      },
      select: {
        id: true,
        reviewStatus: true,
        attempt: { select: { studentId: true, courseOfferingId: true, student: { select: { userId: true } } } },
      },
    })
    if (!violation) return null
    if (!await hasCourseProctorAccess(tx, input.teacherId, input.scheduleId, violation.attempt.courseOfferingId)) return null

    const updated = await tx.violation.update({
      where: { id: violation.id },
      data: {
        reviewStatus: input.reviewStatus,
        reviewNote: input.reviewNote,
        reviewedById: input.userId,
        reviewedAt: new Date(),
      },
      select: {
        id: true,
        reviewStatus: true,
        reviewNote: true,
        reviewedAt: true,
        reviewedById: true,
      },
    })

    await writeAuditLog(tx, {
      userId: input.userId,
      action: 'REVIEW_PROCTORING_VIOLATION',
      entityType: 'Violation',
      entityId: violation.id,
      metadata: { previousStatus: violation.reviewStatus, reviewStatus: input.reviewStatus },
    })

    return { ...updated, studentId: violation.attempt.studentId, studentUserId: violation.attempt.student.userId }
  })
}

export function forceSubmitAttempt(input: {
  teacherId: string
  userId: string
  examId: string
  scheduleId: string
  attemptId: string
  reason: string
}) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.examAttempt.findFirst({
      where: {
        id: input.attemptId,
        examScheduleId: input.scheduleId,
        examSchedule: { examId: input.examId, ...violationAccess(input.teacherId) },
        status: 'IN_PROGRESS',
        deadlineAt: { gt: new Date() },
      },
      select: {
        id: true,
        studentId: true,
        courseOfferingId: true,
        student: { select: { userId: true } },
        examSchedule: { select: { title: true } },
      },
    })
    if (!attempt) return null
    if (!await hasCourseProctorAccess(tx, input.teacherId, input.scheduleId, attempt.courseOfferingId)) return null

    const now = new Date()
    const changed = await tx.examAttempt.updateMany({
      where: { id: attempt.id, status: 'IN_PROGRESS', deadlineAt: { gt: now } },
      data: {
        status: 'GRADING',
        gradingPending: true,
        endedBy: 'PROCTOR',
        forceSubmitReason: input.reason,
        submittedAt: now,
        version: { increment: 1 },
      },
    })
    if (changed.count !== 1) return null

    await tx.examSession.updateMany({ where: { attemptId: attempt.id }, data: { isOnline: false } })
    await writeAuditLog(tx, {
      userId: input.userId,
      action: 'FORCE_SUBMIT_EXAM_ATTEMPT_BY_PROCTOR',
      entityType: 'ExamAttempt',
      entityId: attempt.id,
      metadata: { reason: input.reason, examScheduleId: input.scheduleId },
    })
    return { attemptId: attempt.id, status: 'GRADING' as const, submittedAt: now, studentId: attempt.studentId,
      student: attempt.student, examSchedule: attempt.examSchedule }
  })
}

export function listCameraReport(scheduleId: string, courseOfferingIds: string[]) {
  return prisma.examAttempt.findMany({
    where: { examScheduleId: scheduleId, courseOfferingId: { in: courseOfferingIds } },
    select: {
      id: true,
      student: { select: { studentCode: true, user: { select: { fullName: true } } } },
      violations: {
        where: { source: { in: ['WEBCAM', 'PROCTOR'] } },
        select: {
          violationType: true,
          severity: true,
          reviewStatus: true,
          durationSeconds: true,
          evidences: { select: { id: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  })
}

export function overrideScore(
  teacherId: string,
  userId: string,
  examId: string,
  scheduleId: string,
  attemptId: string,
  score: number,
  reason: string,
  adjustmentType?: string,
  evidenceUrls?: string[],
  violationIds?: string[],
  programmingEvidence?: ProgrammingEvidenceSelection[],
) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.examAttempt.findFirst({
      where: {
        id: attemptId, examScheduleId: scheduleId,
        examSchedule: { examId, ...gradingAccess(teacherId) },
        courseOffering: {
          OR: [
            { teacherId },
          ],
        },
        status: 'PUBLISHED',
      },
      select: { id: true, totalScore: true },
    })
    if (!attempt) return null
    const evidenceSnapshot = await captureProgrammingEvidence(tx, attemptId, adjustmentType, programmingEvidence)
    const updated = await tx.examAttempt.update({
      where: { id: attemptId },
      data: { manualScore: score, totalScore: score, status: 'PUBLISHED', version: { increment: 1 },
        gradingPending: false, gradingClaimToken: null, gradingLeaseUntil: null },
      include: submissionInclude,
    })
    await tx.gradeAppeal.updateMany({
      where: { attemptId },
      data: {
        status: 'RESOLVED',
        teacherReply: reason,
        handledById: teacherId,
        handledAt: new Date(),
      },
    })
    // Lưu ScoreAdjustment cho phúc khảo
    await tx.scoreAdjustment.create({
      data: {
        attemptId,
        adjustedById: teacherId,
        adjustmentType: (adjustmentType as any) ?? 'GRADE_APPEAL',
        previousScore: Number(attempt.totalScore) ?? 0,
        newScore: score,
        reason,
        evidenceUrls: evidenceUrls ?? [],
        violationIds: violationIds ?? [],
        programmingEvidence: evidenceSnapshot,
      },
    })
    await writeAuditLog(tx, {
      userId, action: 'OVERRIDE_EXAM_SCORE', entityType: 'ExamAttempt', entityId: attemptId,
      metadata: { reason, adjustmentType: adjustmentType ?? 'GRADE_APPEAL', previousScore: Number(attempt.totalScore), newScore: score },
    })
    return updated
  })
}

export function finalizeScores(input: {
  teacherId: string
  userId: string
  examId: string
  scheduleId: string
  items: Array<{ attemptId: string; score: number; reason?: string; adjustmentType?: string; evidenceUrls?: string[]; violationIds?: string[]; programmingEvidence?: ProgrammingEvidenceSelection[] }>
}) {
  return prisma.$transaction(async (tx) => {
    const attemptIds = input.items.map((item) => item.attemptId)

    const attempts = await tx.examAttempt.findMany({
      where: {
        id: { in: attemptIds },
        examSchedule: {
          OR: [
            { id: input.scheduleId },
            { makeupOfScheduleId: input.scheduleId },
            { makeupSchedules: { some: { id: input.scheduleId } } },
          ],
          ...gradingAccess(input.teacherId),
        },
        courseOffering: { teacherId: input.teacherId },
        status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADING', 'GRADED'] },
      },
      select: {
        id: true,
        studentId: true,
        courseOfferingId: true,
        examSchedule: { select: { id: true, makeupOfScheduleId: true } },
        totalScore: true,
        autoScore: true,
        manualScore: true,
        student: { select: { userId: true } },
        _count: { select: { violations: true } },
        violationsViewedAt: true,
        programmingSubmissions: {
          orderBy: { submissionNo: 'desc' },
          select: { examQuestionId: true, aiReviewStatus: true, aiReviewViewedAt: true, aiReviewDecision: true },
        },
      },
    })
    if (attempts.length !== attemptIds.length) return null

    // Only the latest submitted code for each question can block finalization.
    const blockedAiReviewAttemptIds = attempts.filter(attempt => {
      const seen = new Set<string>()
      return attempt.programmingSubmissions.some(submission => {
        if (seen.has(submission.examQuestionId)) return false
        seen.add(submission.examQuestionId)
        return ['FLAGGED', 'UNCERTAIN'].includes(submission.aiReviewStatus) && !submission.aiReviewViewedAt && !submission.aiReviewDecision
      })
    }).map(attempt => attempt.id)
    if (blockedAiReviewAttemptIds.length) {
      return { blockedAiReviewAttemptIds, blockedAttemptIds: [], blockedMakeupAttemptIds: [], requiresReason: [], updated: [] }
    }

    // Sinh viên đã được cấp quyền ở ca dự phòng không được chốt lại điểm ca gốc.
    // Giữ kiểm tra này ở repository để không thể bypass bằng cách gọi API trực tiếp.
    const makeupSchedules = await tx.examSchedule.findMany({
      where: { makeupOfScheduleId: input.scheduleId, status: { not: 'CANCELLED' } },
      select: { endTime: true, targetStudents: { select: { studentId: true } } },
    })
    const makeupStudentIds = new Set(
      makeupSchedules
        .filter((schedule) => schedule.endTime > new Date())
        .flatMap((schedule) => schedule.targetStudents.map((target) => target.studentId)),
    )
    const blockedMakeupAttemptIds = attempts
      .filter((attempt) => !attempt.examSchedule.makeupOfScheduleId && makeupStudentIds.has(attempt.studentId))
      .map((attempt) => attempt.id)
    if (blockedMakeupAttemptIds.length > 0) {
      return { blockedAttemptIds: [], blockedMakeupAttemptIds, requiresReason: [], updated: [] }
    }

    // Tự động đánh dấu violationsViewedAt cho các bài đang được chốt nếu chưa xem
    const unviewedViolationAttempts = attempts.filter((attempt) => attempt._count.violations > 0 && !attempt.violationsViewedAt)
    if (unviewedViolationAttempts.length > 0) {
      await tx.examAttempt.updateMany({
        where: { id: { in: unviewedViolationAttempts.map((a) => a.id) } },
        data: {
          violationsViewedAt: new Date(),
          violationsViewedById: input.userId,
        },
      })
    }

    // Kiểm tra: nếu điểm chốt khác điểm hệ thống thì phải có lý do
    const itemMap = new Map(input.items.map((item) => [item.attemptId, item]))
    const requiresReason = attempts
      .filter((attempt) => {
        const item = itemMap.get(attempt.id)!
        const autoScore = attempt.autoScore === null ? null : Number(attempt.autoScore)
        const scoreChanged = autoScore === null ? item.score !== 0 : item.score !== autoScore
        return scoreChanged && !item.reason?.trim()
      })
      .map((attempt) => attempt.id)
    if (requiresReason.length) {
      return { blockedAttemptIds: [], blockedMakeupAttemptIds: [], requiresReason, updated: [] }
    }

    // Nếu là ca dự phòng: tìm attempt PUBLISHED của ca gốc để ghi đè
    const makeupAttempts = attempts.filter((attempt) => Boolean(attempt.examSchedule.makeupOfScheduleId))
    let originalAttemptsByStudentId = new Map<string, string>() // studentId → original attemptId
    if (makeupAttempts.length > 0) {
      const sourceScheduleIds = [...new Set(makeupAttempts.map((attempt) => attempt.examSchedule.makeupOfScheduleId!))]
      const studentIds = attempts.map((a) => a.studentId)
      const originalAttempts = await tx.examAttempt.findMany({
        where: {
          examScheduleId: { in: sourceScheduleIds },
          studentId: { in: studentIds },
          status: 'PUBLISHED',
          gradingPending: false, gradingClaimToken: null, gradingLeaseUntil: null,
        },
        select: { id: true, studentId: true, totalScore: true },
      })
      for (const orig of originalAttempts) {
        originalAttemptsByStudentId.set(orig.studentId, orig.id)
      }
    }

    const updated = []
    for (const attempt of attempts) {
      const item = itemMap.get(attempt.id)!
      const score = item.score
      const previousScore = attempt.totalScore === null ? null : Number(attempt.totalScore)
      const autoScore = attempt.autoScore === null ? null : Number(attempt.autoScore)
      const scoreChanged = autoScore === null ? score !== 0 : score !== autoScore
      const evidenceSnapshot = scoreChanged && item.reason?.trim()
        ? await captureProgrammingEvidence(tx, attempt.id, item.adjustmentType, item.programmingEvidence) : undefined

      updated.push(await tx.examAttempt.update({
        where: { id: attempt.id },
        data: {
          manualScore: score,
          totalScore: score,
          status: 'PUBLISHED',
          gradingPending: false, gradingClaimToken: null, gradingLeaseUntil: null,
          version: { increment: 1 },
        },
        select: {
          id: true,
          totalScore: true,
          courseOfferingId: true,
          examSchedule: { select: { id: true } },
          student: { select: { userId: true } },
        },
      }))

      // Nếu ca dự phòng: ghi đè attempt PUBLISHED của ca gốc (đánh dấu superseded)
      const originalAttemptId = originalAttemptsByStudentId.get(attempt.studentId)
      if (originalAttemptId) {
        await tx.examAttempt.update({
          where: { id: originalAttemptId },
          data: {
            status: 'GRADED', // Đưa về GRADED để không hiển thị là điểm chính thức
            version: { increment: 1 },
          },
        })
        await writeAuditLog(tx, {
          userId: input.userId,
          action: 'OVERRIDE_EXAM_SCORE',
          entityType: 'ExamAttempt',
          entityId: originalAttemptId,
          metadata: {
            reason: 'Ghi đè bởi ca thi dự phòng',
            makeupAttemptId: attempt.id,
            makeupScheduleId: input.scheduleId,
            newScore: score,
          },
        })
      }

      // Lưu ScoreAdjustment khi điểm thay đổi và có lý do
      if (scoreChanged && item.reason?.trim()) {
        await tx.scoreAdjustment.create({
          data: {
            attemptId: attempt.id,
            adjustedById: input.teacherId,
            adjustmentType: (item.adjustmentType as any) ?? 'OTHER',
            previousScore: previousScore ?? 0,
            newScore: score,
            reason: item.reason.trim(),
            evidenceUrls: item.evidenceUrls ?? [],
            violationIds: item.violationIds ?? [],
            programmingEvidence: evidenceSnapshot,
          },
        })
      }

      await writeAuditLog(tx, {
        userId: input.userId,
        action: 'FINALIZE_EXAM_SCORE',
        entityType: 'ExamAttempt',
        entityId: attempt.id,
        metadata: {
          previousScore,
          autoScore,
          finalizedScore: score,
          scoreChanged,
          reason: item.reason ?? null,
          adjustmentType: item.adjustmentType ?? null,
          examScheduleId: input.scheduleId,
          isMakeupSession: Boolean(attempt.examSchedule.makeupOfScheduleId),
        },
      })
    }

    await tx.examSchedule.update({
      where: { id: input.scheduleId },
      data: { resultsPublishedAt: new Date() },
    })
    await tx.examSchedule.updateMany({
      where: { makeupOfScheduleId: input.scheduleId },
      data: { resultsPublishedAt: new Date() },
    })

    return { blockedAttemptIds: [], blockedMakeupAttemptIds: [], requiresReason: [], updated }
  })
}

export function updateResultRelease(
  teacherId: string,
  examId: string,
  scheduleId: string,
  data: { mode: 'IMMEDIATE' | 'MANUAL'; releaseAt?: Date | null; published: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const schedule = await tx.examSchedule.findFirst({
      where: { id: scheduleId, examId, ...gradingAccess(teacherId) }, select: { id: true },
    })
    if (!schedule) return null
    const resultsPublishedAt = data.published || data.mode === 'IMMEDIATE' ? new Date() : null
    await tx.examSchedule.update({
      where: { id: scheduleId },
      data: {
        resultReleaseMode: data.mode,
        resultsPublishedAt,
      },
    })
    await tx.examSchedule.updateMany({
      where: { makeupOfScheduleId: scheduleId },
      data: { resultsPublishedAt },
    })
    await tx.examAttempt.updateMany({
      where: {
        examScheduleId: scheduleId,
        status: resultsPublishedAt ? { in: ['GRADED', 'AUTO_SUBMITTED'] } : 'PUBLISHED',
        gradingPending: false,
        // Không hồi sinh điểm ca gốc đã được thay thế bởi một bài dự phòng đã công bố.
        ...(resultsPublishedAt ? {
          student: {
            examAttempts: {
              none: {
                status: 'PUBLISHED',
          gradingPending: false, gradingClaimToken: null, gradingLeaseUntil: null,
                examSchedule: { makeupOfScheduleId: scheduleId },
              },
            },
          },
        } : {}),
      },
      data: { status: resultsPublishedAt ? 'PUBLISHED' : 'GRADED' },
    })
    return tx.examSchedule.findUniqueOrThrow({
      where: { id: scheduleId },
      select: { id: true, title: true, resultReleaseMode: true, resultReleaseAt: true, resultsPublishedAt: true },
    })
  })
}

export async function listScheduleStudentUserIds(scheduleId: string) {
  const rows = await prisma.enrollment.findMany({
    where: {
      courseOffering: {
        scheduleCourses: { some: { examScheduleId: scheduleId } },
      },
    },
    select: { student: { select: { userId: true } } },
  })
  return rows.map((row) => row.student.userId)
}

export async function listScheduleStudentNotificationTargets(scheduleId: string) {
  const rows = await prisma.examAttempt.findMany({
    where: {
      status: 'PUBLISHED',
      examSchedule: { OR: [{ id: scheduleId }, { makeupOfScheduleId: scheduleId }] },
    },
    select: { id: true, courseOfferingId: true, examScheduleId: true, student: { select: { userId: true } } },
  })
  return rows.map((row) => ({
    attemptId: row.id,
    courseOfferingId: row.courseOfferingId,
    scheduleId: row.examScheduleId,
    userId: row.student.userId,
  }))
}
