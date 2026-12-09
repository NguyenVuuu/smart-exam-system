import type { ExamScheduleStatus, Prisma } from '@prisma/client'
import type { ExamScheduleDto } from '../dtos/exam-schedule.dto'
import type { scheduleInclude } from '../repositories/exam-schedule.repository'

type ScheduleRow = Prisma.ExamScheduleGetPayload<{ include: typeof scheduleInclude }>

export function resolveEffectiveScheduleEndTime(
  endTime: Date,
  activeAttemptDeadlines: readonly Date[],
  now = new Date(),
): Date {
  let effectiveMs = new Date(endTime).getTime()
  const nowMs = now.getTime()
  for (const deadline of activeAttemptDeadlines) {
    const deadlineMs = new Date(deadline).getTime()
    if (deadlineMs > nowMs && deadlineMs > effectiveMs) {
      effectiveMs = deadlineMs
    }
  }
  return new Date(effectiveMs)
}

export function computeScheduleStatus(
  status: ExamScheduleStatus,
  startTime: Date,
  endTime: Date,
  now = new Date(),
): ExamScheduleStatus {
  if (status === 'CANCELLED' || status === 'DRAFT') return status
  const start = new Date(startTime)
  const end = new Date(endTime)
  if (now < start) return 'SCHEDULED'
  if (now >= start && now < end) return 'OPEN'
  return 'CLOSED'
}

export function toExamScheduleDto(row: ScheduleRow): ExamScheduleDto {
  const submittedStatuses = new Set(['SUBMITTED', 'AUTO_SUBMITTED', 'GRADING', 'GRADED', 'PUBLISHED'])
  return {
    id: row.id, title: row.title, startTime: row.startTime, endTime: row.endTime,
    durationMinutes: row.durationMinutes, maxAttempts: row.maxAttempts,
    status: computeScheduleStatus(row.status, row.startTime, row.endTime),
    locationMode: row.locationMode, distributionMode: row.distributionMode,
    resultReleaseMode: row.resultReleaseMode, reviewPolicy: row.reviewPolicy,
    attemptCount: row._count.attempts,
    participantCount: new Set(row.attempts.map(({ studentId }) => studentId)).size,
    submissionCount: row.attempts.filter(({ status }) => submittedStatuses.has(status)).length,
    hasPassword: Boolean(row.passwordHash), exam: row.exam,
    enableTabLock: row.enableTabLock,
    requireFullscreen: row.requireFullscreen, enableWebcam: row.enableWebcam,
    enableScreenMonitoring: row.enableScreenMonitoring,
    blockCopyPaste: row.blockCopyPaste, blockRightClick: row.blockRightClick,
    allowedIpRanges: row.allowedIpRanges, randomQuestionCount: row.randomQuestionCount,
    resultReleaseAt: row.resultReleaseAt, reviewStartAt: row.reviewStartAt, reviewEndAt: row.reviewEndAt,
    courses: row.scheduleCourses.map(({ courseOffering, proctors }) => ({
      id: courseOffering.id, code: courseOffering.code,
      proctors: proctors.map(({ teacher }) => ({ id: teacher.id, code: teacher.teacherCode, fullName: teacher.user.fullName })),
    })),
    targetStudents: row.targetStudents.map(({ student }) => ({
      id: student.id,
      studentCode: student.studentCode,
      fullName: student.user.fullName,
    })),
    createdAt: row.createdAt, updatedAt: row.updatedAt,
    makeupOfScheduleId: row.makeupOfScheduleId ?? null,
  }
}
