import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { asyncHandler } from '../../middlewares/asyncHandler'
import { authenticate } from '../auth/middlewares/authenticate'
import { requireRoles } from '../auth'
import { sendSuccess } from '../../utils/httpResponse'
import * as service from './proctor-chat.service'

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
}).single('image')

const scheduleParamsSchema = z.object({
  scheduleId: z.string().uuid(),
})

const proctorStudentParamsSchema = z.object({
  scheduleId: z.string().uuid(),
  studentId: z.string().uuid(),
})

const messageParamsSchema = z.object({
  messageId: z.string().uuid(),
})

const sendBodySchema = z.object({
  content: z.string().max(2000).optional(),
  attemptId: z.string().uuid().optional().nullable(),
})

const router = Router()
router.use(authenticate)

// ── Student routes ────────────────────────────────────────────────────────────
router.get(
  '/student/schedules/:scheduleId/messages',
  requireRoles('STUDENT'),
  asyncHandler(async (req, res) => {
    const { scheduleId } = scheduleParamsSchema.parse(req.params)
    const items = await service.listStudentMessages(req.user!.profileId, scheduleId)
    sendSuccess(res, { items })
  }),
)

router.get(
  '/student/schedules/:scheduleId/unread-count',
  requireRoles('STUDENT'),
  asyncHandler(async (req, res) => {
    const { scheduleId } = scheduleParamsSchema.parse(req.params)
    const unreadCount = await service.getStudentUnreadCount(req.user!.profileId, scheduleId)
    sendSuccess(res, { unreadCount })
  }),
)

router.post(
  '/student/schedules/:scheduleId/messages',
  requireRoles('STUDENT'),
  uploadImage,
  asyncHandler(async (req, res) => {
    const { scheduleId } = scheduleParamsSchema.parse(req.params)
    const body = sendBodySchema.parse(req.body ?? {})
    const item = await service.sendStudentMessage(req.user!.profileId, req.user!.id, scheduleId, {
      content: body.content,
      attemptId: body.attemptId,
      file: req.file,
    })
    sendSuccess(res, item, 201)
  }),
)

// ── Proctor / Teacher / Admin routes ──────────────────────────────────────────
router.get(
  '/schedules/:scheduleId/threads',
  requireRoles('TEACHER', 'DEPARTMENT_HEAD', 'EDUCATION_OFFICER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { scheduleId } = scheduleParamsSchema.parse(req.params)
    const items = await service.listScheduleChatThreads(
      req.user!.id,
      req.user!.profileId,
      req.user!.role,
      scheduleId,
    )
    sendSuccess(res, { items })
  }),
)

router.get(
  '/schedules/:scheduleId/students/:studentId/messages',
  requireRoles('TEACHER', 'DEPARTMENT_HEAD', 'EDUCATION_OFFICER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { scheduleId, studentId } = proctorStudentParamsSchema.parse(req.params)
    const items = await service.listProctorStudentMessages(
      req.user!.id,
      req.user!.profileId,
      req.user!.role,
      scheduleId,
      studentId,
    )
    sendSuccess(res, { items })
  }),
)

router.post(
  '/schedules/:scheduleId/students/:studentId/messages',
  requireRoles('TEACHER', 'DEPARTMENT_HEAD', 'EDUCATION_OFFICER', 'ADMIN'),
  uploadImage,
  asyncHandler(async (req, res) => {
    const { scheduleId, studentId } = proctorStudentParamsSchema.parse(req.params)
    const body = sendBodySchema.parse(req.body ?? {})
    const item = await service.sendProctorMessage(
      req.user!.id,
      req.user!.profileId,
      req.user!.role,
      scheduleId,
      studentId,
      {
        content: body.content,
        attemptId: body.attemptId,
        file: req.file,
      },
    )
    sendSuccess(res, item, 201)
  }),
)

// ── Authenticated attachment stream (Student owner or Schedule Proctor) ───────
router.get(
  '/messages/:messageId/attachment',
  requireRoles('STUDENT', 'TEACHER', 'DEPARTMENT_HEAD', 'EDUCATION_OFFICER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { messageId } = messageParamsSchema.parse(req.params)
    const { stream, mimeType } = await service.getChatAttachmentStream(req.user!, messageId)
    res.setHeader('Content-Type', mimeType)
    res.setHeader('Cache-Control', 'private, max-age=300')
    stream.pipe(res)
  }),
)

export default router
