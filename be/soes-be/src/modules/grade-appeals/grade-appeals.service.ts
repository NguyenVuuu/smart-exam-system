import prisma from '../../lib/prisma'
import type { Prisma } from '@prisma/client'
import { ConflictError, NotFoundError } from '../../errors/AppError'
import { toPagination } from '../../utils/pagination'
import { emitStudentEvent, emitTeacherEvent } from '../proctoring/proctoring-realtime.events'
import { notifyUsers } from '../notifications/notifications.service'
import type { CreateGradeAppealBody, TeacherGradeAppealQuery, UpdateGradeAppealBody } from './grade-appeals.validator'

const completedStatuses = ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADING', 'GRADED', 'PUBLISHED', 'INVALIDATED'] as const

function toDto(row: any) {
  return {
    id: row.id,
    reason: row.reason,
    status: row.status,
    teacherReply: row.teacherReply,
    handledAt: row.handledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    attemptId: row.attemptId,
    student: row.student ? {
      id: row.student.id,
      studentCode: row.student.studentCode,
      fullName: row.student.user.fullName,
    } : undefined,
    exam: row.attempt ? {
      examId: row.attempt.examSchedule.examId,
      scheduleId: row.attempt.examScheduleId,
      courseOfferingId: row.attempt.courseOfferingId,
      title: row.attempt.examSchedule.exam.title,
      scheduleTitle: row.attempt.examSchedule.title,
      score: row.attempt.totalScore === null ? null : Number(row.attempt.totalScore),
      maxScore: Number(row.attempt.examSchedule.exam.totalPoints),
      submittedAt: row.attempt.submittedAt,
    } : undefined,
    handledBy: row.handledBy ? {
      id: row.handledBy.id,
      fullName: row.handledBy.user.fullName,
    } : null,
  }
}

export async function createStudentAppeal(
  studentId: string,
  scheduleId: string,
  attemptId: string,
  body: CreateGradeAppealBody,
) {
  const attempt = await prisma.examAttempt.findFirst({
    where: {
      id: attemptId,
      studentId,
      // Cho phép mở phúc khảo bằng ca gốc khi attempt thuộc ca dự phòng của ca đó.
      examSchedule: {
        OR: [
          { id: scheduleId },
          { makeupOfScheduleId: scheduleId },
        ],
      },
    },
    include: {
      student: { include: { user: true } },
      courseOffering: { include: { teacher: { include: { user: true } } } },
      examSchedule: { include: { exam: true } },
    },
  })
  if (!attempt) throw new NotFoundError('Exam attempt not found')
  if (!completedStatuses.includes(attempt.status as any)) {
    throw new ConflictError('Grade appeal can only be created after the attempt is completed')
  }
  if (attempt.status !== 'PUBLISHED') {
    throw new ConflictError('Grade appeal can only be created after the final score is published')
  }

  const existingAppeal = await prisma.gradeAppeal.findFirst({
    where: { attemptId, studentId },
  })
  if (existingAppeal) throw new ConflictError('Only one grade appeal is allowed for this attempt')

  const row = await prisma.gradeAppeal.create({
    data: {
      attemptId,
      studentId,
      reason: body.reason,
    },
    include: includeAppeal(),
  })
  const dto = toDto(row)
  const teacher = attempt.courseOffering.teacher
  const notificationPayload = {
    ...dto,
    teacherId: teacher.id,
    receivedAt: new Date().toISOString(),
  }

  await notifyUsers(
    [teacher.userId],
    'Yêu cầu phúc khảo mới',
    `${attempt.student.user.fullName} (${attempt.student.studentCode}) đã gửi phúc khảo cho ${attempt.examSchedule.exam.title}.`,
    { link: '/teacher/grading-reports' },
  ).catch(() => undefined)
  emitTeacherEvent(teacher.id, 'grade_appeal:created', notificationPayload)
  return dto
}

export async function listStudentAppeals(studentId: string, scheduleId: string, attemptId: string) {
  const attempt = await prisma.examAttempt.findFirst({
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
  })
  if (!attempt) throw new NotFoundError('Exam attempt not found')
  const rows = await prisma.gradeAppeal.findMany({
    where: { attemptId, studentId },
    orderBy: { createdAt: 'desc' },
    include: includeAppeal(),
  })
  return { items: rows.map(toDto) }
}

function teacherAppealAccess(teacherId: string): Prisma.GradeAppealWhereInput {
  return {
    attempt: {
      examSchedule: {
        scheduleCourses: {
          some: {
            OR: [
              { courseOffering: { teacherId } },
              { proctors: { some: { teacherId } } },
            ],
          },
        },
      },
    },
  }
}

export async function listTeacherAppeals(teacherId: string, query: TeacherGradeAppealQuery) {
  const where: Prisma.GradeAppealWhereInput = { AND: [
    teacherAppealAccess(teacherId),
    ...(query.status === 'ALL' ? [] : [{ status: query.status }]),
    ...(query.subjectId ? [{ attempt: { examSchedule: { exam: { subjectId: query.subjectId } } } }] : []),
    ...(query.examId ? [{ attempt: { examSchedule: { examId: query.examId } } }] : []),
  ] }
  const [total, openCount, rows, filterExams] = await Promise.all([
    prisma.gradeAppeal.count({ where }),
    prisma.gradeAppeal.count({
      where: { ...teacherAppealAccess(teacherId), status: { in: ['PENDING', 'IN_REVIEW'] } },
    }),
    prisma.gradeAppeal.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: includeAppeal(),
    }),
    prisma.exam.findMany({
      where: { schedules: { some: {
        attempts: { some: { gradeAppeals: { some: {} } } },
        scheduleCourses: { some: { OR: [
          { courseOffering: { teacherId } },
          { proctors: { some: { teacherId } } },
        ] } },
      } } },
      select: { id: true, title: true, subjectId: true, subject: { select: { code: true, name: true } } },
    }),
  ])
  const exams = filterExams.map((exam) => ({ id: exam.id, title: exam.title, subjectId: exam.subjectId }))
    .sort((a, b) => a.title.localeCompare(b.title, 'vi'))
  const subjects = [...new Map(filterExams.map((exam) => [exam.subjectId, {
    id: exam.subjectId, code: exam.subject.code, name: exam.subject.name,
  }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  return { items: rows.map(toDto), openCount, filters: { subjects, exams }, pagination: toPagination(query.page, query.pageSize, total) }
}

export async function getTeacherAppeal(teacherId: string, appealId: string) {
  const row = await prisma.gradeAppeal.findFirst({
    where: { id: appealId, ...teacherAppealAccess(teacherId) },
    include: includeAppeal(),
  })
  if (!row) throw new NotFoundError('Grade appeal not found')
  return toDto(row)
}

export async function updateTeacherAppeal(teacherId: string, appealId: string, body: UpdateGradeAppealBody) {
  const appeal = await prisma.gradeAppeal.findFirst({
    where: { id: appealId, ...teacherAppealAccess(teacherId) },
  })
  if (!appeal) throw new NotFoundError('Grade appeal not found')
  if (!['PENDING', 'IN_REVIEW'].includes(appeal.status)) {
    throw new ConflictError('Grade appeal has already been completed')
  }

  const row = await prisma.gradeAppeal.update({
    where: { id: appealId },
    data: {
      status: body.status,
      teacherReply: body.teacherReply,
      handledById: teacherId,
      handledAt: body.status === 'IN_REVIEW' ? null : new Date(),
    },
    include: includeAppeal(),
  })
  const dto = toDto(row)
  const statusText = body.status === 'IN_REVIEW'
    ? 'đang được giảng viên xem xét'
    : 'đã bị từ chối'
  const replySuffix = body.teacherReply?.trim() ? ` Phản hồi: ${body.teacherReply.trim()}` : ''
  await notifyUsers(
    [row.student.userId],
    'Cập nhật yêu cầu phúc khảo',
    `Yêu cầu phúc khảo bài "${row.attempt.examSchedule.exam.title}" ${statusText}.${replySuffix}`,
    { link: `/student/course-offerings/${row.attempt.courseOfferingId}/exam-schedules/${row.attempt.examScheduleId}/result?attemptId=${row.attemptId}` },
  ).catch(() => undefined)
  emitTeacherEvent(teacherId, 'grade_appeal:updated', dto)
  emitStudentEvent(row.studentId, 'grade_appeal:updated', dto)
  return dto
}

function includeAppeal() {
  return {
    student: { include: { user: true } },
    handledBy: { include: { user: true } },
    attempt: {
      include: {
        examSchedule: { include: { exam: true } },
      },
    },
  } as const
}
