import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { createReadStream, existsSync } from 'node:fs'
import path from 'node:path'
import type { Readable } from 'node:stream'
import prisma from '../../lib/prisma'
import redis from '../../lib/redis'
import { s3Config } from '../../config/storage'
import { getS3Object, putS3Object } from '../../lib/s3'
import { AppError, ForbiddenError, NotFoundError } from '../../errors/AppError'
import { logger } from '../../lib/logger'
import {
  emitAttemptEvent,
  emitProctoringEvent,
  emitStudentEvent,
} from '../proctoring/proctoring-realtime.events'

const LOCAL_CHAT_UPLOAD_ROOT = path.join(process.cwd(), 'uploads', 'proctor-chat')
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])
const RATE_LIMIT_SECONDS = 2

export interface ProctorChatMessageDto {
  id: string
  scheduleId: string
  studentId: string
  studentCode: string
  studentName: string
  attemptId: string | null
  senderUserId: string
  senderName: string
  senderRole: 'STUDENT' | 'PROCTOR'
  content: string
  attachmentUrl: string | null
  attachmentMimeType: string | null
  readByProctorAt: string | null
  readByStudentAt: string | null
  createdAt: string
}

export interface ProctorChatThreadSummaryDto {
  studentId: string
  studentCode: string
  studentName: string
  unreadCount: number
  totalCount: number
  lastMessage: {
    id: string
    content: string
    hasAttachment: boolean
    senderRole: 'STUDENT' | 'PROCTOR'
    senderName: string
    createdAt: string
  } | null
}

function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-')
}

function extensionFromMime(mime: string): string {
  if (mime === 'image/png') return '.png'
  if (mime === 'image/webp') return '.webp'
  return '.jpg'
}

function toMessageDto(row: {
  id: string
  examScheduleId: string
  studentId: string
  attemptId: string | null
  senderUserId: string
  senderRole: 'STUDENT' | 'PROCTOR'
  content: string
  attachmentObjectName: string | null
  attachmentMimeType: string | null
  readByProctorAt: Date | null
  readByStudentAt: Date | null
  createdAt: Date
  student: { studentCode: string; user: { fullName: string } }
  sender: { fullName: string }
}): ProctorChatMessageDto {
  return {
    id: row.id,
    scheduleId: row.examScheduleId,
    studentId: row.studentId,
    studentCode: row.student.studentCode,
    studentName: row.student.user.fullName,
    attemptId: row.attemptId,
    senderUserId: row.senderUserId,
    senderName: row.sender.fullName,
    senderRole: row.senderRole,
    content: row.content,
    attachmentUrl: row.attachmentObjectName ? `/api/proctor-chat/messages/${row.id}/attachment` : null,
    attachmentMimeType: row.attachmentMimeType,
    readByProctorAt: row.readByProctorAt?.toISOString() ?? null,
    readByStudentAt: row.readByStudentAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}

async function assertStudentScheduleAccess(studentId: string, scheduleId: string) {
  const schedule = await prisma.examSchedule.findUnique({
    where: { id: scheduleId },
    select: {
      id: true,
      status: true,
      startTime: true,
      endTime: true,
      scheduleCourses: { select: { courseOfferingId: true } },
      targetStudents: { select: { studentId: true } },
    },
  })
  if (!schedule || schedule.status === 'DRAFT' || schedule.status === 'CANCELLED') {
    throw new NotFoundError('Không tìm thấy ca thi')
  }

  if (schedule.targetStudents.length > 0 && !schedule.targetStudents.some((item) => item.studentId === studentId)) {
    throw new ForbiddenError('Bạn không thuộc danh sách dự thi của ca thi này')
  }

  const courseOfferingIds = schedule.scheduleCourses.map((item) => item.courseOfferingId)
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, courseOfferingId: { in: courseOfferingIds } },
    select: { id: true },
  })
  if (!enrollment) {
    throw new ForbiddenError('Bạn không có quyền truy cập phòng hỗ trợ của ca thi này')
  }

  return schedule
}

async function assertProctorScheduleAccess(
  userId: string,
  profileId: string,
  role: string,
  scheduleId: string,
) {
  const schedule = await prisma.examSchedule.findUnique({
    where: { id: scheduleId },
    select: {
      id: true,
      createdById: true,
      scheduleCourses: {
        select: {
          courseOffering: { select: { teacherId: true } },
          proctors: { select: { teacherId: true } },
        },
      },
    },
  })
  if (!schedule) {
    throw new NotFoundError('Không tìm thấy ca thi')
  }
  if (role === 'ADMIN' || role === 'EDUCATION_OFFICER') return schedule

  const hasAccess =
    schedule.createdById === userId ||
    schedule.scheduleCourses.some(
      (item) =>
        item.courseOffering.teacherId === profileId ||
        item.proctors.some((proctor) => proctor.teacherId === profileId),
    )

  if (!hasAccess) {
    throw new ForbiddenError('Bạn không có quyền giám sát ca thi này')
  }
  return schedule
}

async function checkRateLimit(userId: string) {
  try {
    const key = `proctor-chat:rl:${userId}`
    const acquired = await redis.set(key, '1', 'EX', RATE_LIMIT_SECONDS, 'NX')
    if (!acquired) {
      throw new AppError(429, 'Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi vài giây')
    }
  } catch (err) {
    if (err instanceof AppError) throw err
    // Never block exam support chat if Redis rate-limit check fails
  }
}

async function storeChatAttachment(
  scheduleId: string,
  studentId: string,
  file?: Express.Multer.File,
): Promise<{ objectName: string; mimeType: string; storageProvider: 'S3' | 'LOCAL' } | null> {
  if (!file) return null
  if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
    throw new AppError(400, 'Chỉ hỗ trợ đính kèm ảnh định dạng PNG, JPG hoặc WebP')
  }

  const ext = extensionFromMime(file.mimetype)
  const objectName = `proctor-chat/${safeSegment(scheduleId)}/${safeSegment(studentId)}/${randomUUID()}${ext}`

  if (s3Config.evidenceBucket) {
    try {
      await putS3Object(s3Config.evidenceBucket, objectName, file.buffer, file.mimetype, file.originalname)
      return { objectName, mimeType: file.mimetype, storageProvider: 'S3' }
    } catch (error) {
      logger.warn('S3 upload failed for proctor chat attachment, falling back to local storage', {
        objectName,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  const fullPath = path.join(LOCAL_CHAT_UPLOAD_ROOT, objectName)
  await mkdir(path.dirname(fullPath), { recursive: true })
  await writeFile(fullPath, file.buffer)
  return { objectName, mimeType: file.mimetype, storageProvider: 'LOCAL' }
}

const messageInclude = {
  student: { select: { studentCode: true, user: { select: { fullName: true } } } },
  sender: { select: { fullName: true } },
} as const

export async function listStudentMessages(studentId: string, scheduleId: string): Promise<ProctorChatMessageDto[]> {
  await assertStudentScheduleAccess(studentId, scheduleId)
  const now = new Date()

  await prisma.examProctorMessage.updateMany({
    where: {
      examScheduleId: scheduleId,
      studentId,
      senderRole: 'PROCTOR',
      readByStudentAt: null,
    },
    data: { readByStudentAt: now },
  })

  const rows = await prisma.examProctorMessage.findMany({
    where: { examScheduleId: scheduleId, studentId },
    include: messageInclude,
    orderBy: { createdAt: 'asc' },
    take: 200,
  })
  return rows.map(toMessageDto)
}

export async function getStudentUnreadCount(studentId: string, scheduleId: string): Promise<number> {
  await assertStudentScheduleAccess(studentId, scheduleId)
  return prisma.examProctorMessage.count({
    where: {
      examScheduleId: scheduleId,
      studentId,
      senderRole: 'PROCTOR',
      readByStudentAt: null,
    },
  })
}

export async function sendStudentMessage(
  studentId: string,
  userId: string,
  scheduleId: string,
  input: { content?: string; attemptId?: string | null; file?: Express.Multer.File },
): Promise<ProctorChatMessageDto> {
  const schedule = await assertStudentScheduleAccess(studentId, scheduleId)
  await checkRateLimit(userId)

  const now = new Date()
  const openBufferStart = new Date(schedule.startTime.getTime() - 15 * 60_000)
  if (now < openBufferStart) {
    throw new ForbiddenError('Phòng chat hỗ trợ sẽ mở trước giờ thi 15 phút')
  }

  let resolvedAttemptId: string | null = null
  let hasActiveAttempt = false
  if (input.attemptId) {
    const attempt = await prisma.examAttempt.findFirst({
      where: { id: input.attemptId, examScheduleId: scheduleId, studentId },
      select: { id: true, status: true, deadlineAt: true },
    })
    resolvedAttemptId = attempt?.id ?? null
    hasActiveAttempt = Boolean(attempt && attempt.status === 'IN_PROGRESS' && attempt.deadlineAt > now)
  } else {
    const latestAttempt = await prisma.examAttempt.findFirst({
      where: { examScheduleId: scheduleId, studentId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, deadlineAt: true },
    })
    resolvedAttemptId = latestAttempt?.id ?? null
    hasActiveAttempt = Boolean(latestAttempt && latestAttempt.status === 'IN_PROGRESS' && latestAttempt.deadlineAt > now)
  }

  const chatCloseTime = new Date(schedule.endTime.getTime() + 15 * 60_000)
  if (now >= chatCloseTime && !hasActiveAttempt) {
    throw new ForbiddenError('Phòng chat hỗ trợ đã đóng sau khi kết thúc ca thi 15 phút. Bạn chỉ có thể xem lại lịch sử trao đổi')
  }

  const content = (input.content ?? '').trim()
  if (!content && !input.file) {
    throw new AppError(400, 'Vui lòng nhập nội dung tin nhắn hoặc đính kèm ảnh lỗi')
  }

  const stored = await storeChatAttachment(scheduleId, studentId, input.file)

  const created = await prisma.examProctorMessage.create({
    data: {
      examScheduleId: scheduleId,
      studentId,
      attemptId: resolvedAttemptId,
      senderUserId: userId,
      senderRole: 'STUDENT',
      content: content || '[Ảnh chụp lỗi đính kèm]',
      attachmentObjectName: stored?.objectName ?? null,
      attachmentMimeType: stored?.mimeType ?? null,
      storageProvider: stored?.storageProvider ?? null,
      readByStudentAt: now,
      readByProctorAt: null,
    },
    include: messageInclude,
  })

  const dto = toMessageDto(created)
  emitProctoringEvent(scheduleId, 'proctor:chat:message', dto)
  emitStudentEvent(studentId, 'proctor:chat:message', dto)
  if (resolvedAttemptId) emitAttemptEvent(resolvedAttemptId, 'proctor:chat:message', dto)
  return dto
}

export async function listScheduleChatThreads(
  userId: string,
  profileId: string,
  role: string,
  scheduleId: string,
): Promise<ProctorChatThreadSummaryDto[]> {
  await assertProctorScheduleAccess(userId, profileId, role, scheduleId)

  const rows = await prisma.examProctorMessage.findMany({
    where: { examScheduleId: scheduleId },
    include: messageInclude,
    orderBy: { createdAt: 'desc' },
    take: 1000,
  })

  const threadMap = new Map<string, ProctorChatThreadSummaryDto>()
  for (const row of rows) {
    const existing = threadMap.get(row.studentId)
    const isUnread = row.senderRole === 'STUDENT' && row.readByProctorAt === null
    if (!existing) {
      threadMap.set(row.studentId, {
        studentId: row.studentId,
        studentCode: row.student.studentCode,
        studentName: row.student.user.fullName,
        unreadCount: isUnread ? 1 : 0,
        totalCount: 1,
        lastMessage: {
          id: row.id,
          content: row.content,
          hasAttachment: Boolean(row.attachmentObjectName),
          senderRole: row.senderRole,
          senderName: row.sender.fullName,
          createdAt: row.createdAt.toISOString(),
        },
      })
    } else {
      existing.totalCount += 1
      if (isUnread) existing.unreadCount += 1
    }
  }

  return Array.from(threadMap.values())
}

export async function listProctorStudentMessages(
  userId: string,
  profileId: string,
  role: string,
  scheduleId: string,
  studentId: string,
): Promise<ProctorChatMessageDto[]> {
  await assertProctorScheduleAccess(userId, profileId, role, scheduleId)
  const now = new Date()

  await prisma.examProctorMessage.updateMany({
    where: {
      examScheduleId: scheduleId,
      studentId,
      senderRole: 'STUDENT',
      readByProctorAt: null,
    },
    data: { readByProctorAt: now },
  })

  const rows = await prisma.examProctorMessage.findMany({
    where: { examScheduleId: scheduleId, studentId },
    include: messageInclude,
    orderBy: { createdAt: 'asc' },
    take: 200,
  })
  return rows.map(toMessageDto)
}

export async function sendProctorMessage(
  userId: string,
  profileId: string,
  role: string,
  scheduleId: string,
  studentId: string,
  input: { content?: string; attemptId?: string | null; file?: Express.Multer.File },
): Promise<ProctorChatMessageDto> {
  await assertProctorScheduleAccess(userId, profileId, role, scheduleId)

  const content = (input.content ?? '').trim()
  if (!content && !input.file) {
    throw new AppError(400, 'Vui lòng nhập nội dung phản hồi hoặc đính kèm ảnh')
  }

  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true } })
  if (!student) throw new NotFoundError('Không tìm thấy sinh viên')

  let resolvedAttemptId: string | null = input.attemptId ?? null
  if (!resolvedAttemptId) {
    const latestAttempt = await prisma.examAttempt.findFirst({
      where: { examScheduleId: scheduleId, studentId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    resolvedAttemptId = latestAttempt?.id ?? null
  }

  const stored = await storeChatAttachment(scheduleId, studentId, input.file)
  const now = new Date()

  await prisma.examProctorMessage.updateMany({
    where: {
      examScheduleId: scheduleId,
      studentId,
      senderRole: 'STUDENT',
      readByProctorAt: null,
    },
    data: { readByProctorAt: now },
  })

  const created = await prisma.examProctorMessage.create({
    data: {
      examScheduleId: scheduleId,
      studentId,
      attemptId: resolvedAttemptId,
      senderUserId: userId,
      senderRole: 'PROCTOR',
      content: content || '[Ảnh đính kèm từ giám thị]',
      attachmentObjectName: stored?.objectName ?? null,
      attachmentMimeType: stored?.mimeType ?? null,
      storageProvider: stored?.storageProvider ?? null,
      readByProctorAt: now,
      readByStudentAt: null,
    },
    include: messageInclude,
  })

  const dto = toMessageDto(created)
  emitProctoringEvent(scheduleId, 'proctor:chat:message', dto)
  emitStudentEvent(studentId, 'proctor:chat:message', dto)
  if (resolvedAttemptId) emitAttemptEvent(resolvedAttemptId, 'proctor:chat:message', dto)
  return dto
}

export async function getChatAttachmentStream(
  user: { id: string; profileId: string; role: string },
  messageId: string,
): Promise<{ stream: Readable; mimeType: string }> {
  const message = await prisma.examProctorMessage.findUnique({
    where: { id: messageId },
    select: {
      examScheduleId: true,
      studentId: true,
      attachmentObjectName: true,
      attachmentMimeType: true,
      storageProvider: true,
    },
  })
  if (!message || !message.attachmentObjectName) {
    throw new NotFoundError('Không tìm thấy ảnh đính kèm')
  }

  if (user.role === 'STUDENT') {
    if (message.studentId !== user.profileId) {
      throw new ForbiddenError('Bạn không có quyền xem ảnh đính kèm này')
    }
  } else {
    await assertProctorScheduleAccess(user.id, user.profileId, user.role, message.examScheduleId)
  }

  const mimeType = message.attachmentMimeType || 'image/jpeg'

  if (message.storageProvider === 'S3' && s3Config.evidenceBucket) {
    const object = await getS3Object(s3Config.evidenceBucket, message.attachmentObjectName)
    return { stream: object.stream, mimeType }
  }

  const fullPath = path.join(LOCAL_CHAT_UPLOAD_ROOT, message.attachmentObjectName)
  if (!existsSync(fullPath)) {
    throw new NotFoundError('Tệp ảnh không còn tồn tại trên máy chủ')
  }
  return { stream: createReadStream(fullPath), mimeType }
}
