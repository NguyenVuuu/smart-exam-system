import express from 'express'
import { readinessHandler } from './middlewares/readiness'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import path from 'path'
import { errorHandler } from './middlewares/errorHandler'
import { authRoutes, authenticate, requireRoles } from './modules/auth'
import { studentDashboardRoutes } from './modules/student-dashboard'
import { studentLearningAnalyticsRoutes, teacherLearningAnalyticsRoutes } from './modules/learning-analytics'
import { studentAiAgentRoutes, teacherAiAgentRoutes } from './modules/ai-agents'
import { studentSubjectsRoutes } from './modules/student-subjects'
import { studentCourseDetailRoutes } from './modules/student-course-detail'
import { studentTakeExamRoutes } from './modules/student-take-exam'
import { studentFaceRoutes, teacherFaceRoutes } from './modules/student-face'
import { studentPortalRoutes } from './modules/student-portal'
import { adminAcademicRoutes } from './modules/admin-academic'
import { adminUsersRoutes } from './modules/admin-users'
import { adminPermissionsRoutes } from './modules/admin-permissions'
import { teacherCoursesRoutes } from './modules/teacher-courses'
import { teacherQuestionsRoutes } from './modules/teacher-questions'
import { learningTopicsRoutes } from './modules/learning-topics'
import { teacherExamsRoutes } from './modules/teacher-exams'
import { reviewGroupRoutes, backofficeReviewGroupRoutes } from './modules/exam-review-groups'
import { examScheduleRoutes } from './modules/exam-schedules'
import { adminContentRoutes } from './modules/admin-content'
import { adminAuditLogRoutes } from './modules/admin-audit-logs'
import { adminMonitoringRoutes } from './modules/admin-monitoring'
import gradeAppealsRoutes from './modules/grade-appeals/grade-appeals.routes'
import {
  adminSystemSettingsRoutes,
  publicSystemSettingsRouter,
  teacherSystemSettingsRouter,
} from './modules/admin-system-settings'
import { aiQuestionGenerationRoutes } from './modules/ai-question-generation'
import { corsConfig, proxyConfig } from './config'
import { auditRequestContext } from './middlewares/auditRequestContext'
import { requestPerformance } from './middlewares/requestPerformance'
import { allRoleNotificationsRoutes, notificationsRoutes } from './modules/notifications'
import storageRoutes from './modules/object-storage/storage.routes'
import webrtcRoutes from './modules/webrtc/webrtc.routes'
import proctorChatRoutes from './modules/proctor-chat/proctor-chat.routes'

const app = express()
app.set('trust proxy', proxyConfig.trustProxy)
app.use(requestPerformance)

// ── Core Middlewares ──────────────────────────────────────
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. curl, Postman)
      if (!origin || corsConfig.allowedOrigins.includes(origin)) {
        callback(null, true)
      } else {
        callback(new Error(`CORS blocked: ${origin}`))
      }
    },
    credentials: true,
  }),
)
app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser())
app.use(auditRequestContext)
app.use(
  '/api/local-evidence',
  authenticate,
  requireRoles('TEACHER', 'DEPARTMENT_HEAD', 'ADMIN', 'EDUCATION_OFFICER'),
  express.static(path.join(process.cwd(), 'uploads', 'evidence')),
)

// ── Routes ────────────────────────────────────────────────
app.use('/api/storage', storageRoutes)
app.use('/api/webrtc', webrtcRoutes)
app.use('/api/proctor-chat', proctorChatRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/teacher/notifications', notificationsRoutes)
app.use('/api/notifications', allRoleNotificationsRoutes)
app.use('/api/system-settings', publicSystemSettingsRouter)
app.use('/api/student', studentDashboardRoutes)
app.use('/api/student', studentLearningAnalyticsRoutes)
app.use('/api/student', studentAiAgentRoutes)
app.use('/api/student', studentSubjectsRoutes)
app.use('/api/student/course-offerings', studentCourseDetailRoutes)
app.use('/api/student', studentTakeExamRoutes)
app.use('/api/student', studentFaceRoutes)
app.use('/api/teacher', teacherFaceRoutes)
app.use('/api/student', gradeAppealsRoutes)
app.use('/api/student', studentPortalRoutes)
app.use('/api/admin', adminAcademicRoutes)
app.use('/api/admin', adminUsersRoutes)
app.use('/api/admin', adminPermissionsRoutes)
app.use('/api/admin', backofficeReviewGroupRoutes)
app.use('/api/admin', examScheduleRoutes)
app.use('/api/admin', adminContentRoutes)
app.use('/api/admin', adminAuditLogRoutes)
app.use('/api/admin', adminMonitoringRoutes)
app.use('/api/admin', adminSystemSettingsRoutes)
app.use('/api/teacher', teacherCoursesRoutes)
app.use('/api/teacher', teacherSystemSettingsRouter)
app.use('/api/teacher', teacherQuestionsRoutes)
app.use('/api/teacher', teacherLearningAnalyticsRoutes)
app.use('/api/teacher', teacherAiAgentRoutes)
app.use('/api/teacher', learningTopicsRoutes)
app.use('/api/teacher', teacherExamsRoutes)
app.use('/api/teacher', reviewGroupRoutes)
app.use('/api/teacher', gradeAppealsRoutes)
app.use('/api/teacher', aiQuestionGenerationRoutes)

// ── Health check ──────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})
app.get('/ready', readinessHandler)

// ── Error Handler (must be last) ─────────────────────────
app.use(errorHandler)

export default app
