import type { Server as HttpServer } from 'http'
import { Server, type Socket } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import redis from '../../lib/redis'
import { logger } from '../../lib/logger'
import { waitForRedisReady } from '../../lib/redis-ready'
import { corsConfig } from '../../config'
import { tokenBlacklist } from '../../lib/redis'
import { verifyAccessToken, type AccountRole } from '../../utils/jwt'
import * as teacherGrading from '../teacher-exams/services/teacher-exam-grading.service'
import * as studentTakeExam from '../student-take-exam/services/student-take-exam.service'
import * as live from '../proctoring-live/proctoring-live.service'
import { setProctoringEmitter } from './proctoring-realtime.events'
import { attemptRoom, isTeacherRole, joinStudentAttemptRoom, scheduleRoom } from './proctoring-room.policy'
import { requireMonitoringSocketAccess } from '../admin-monitoring/admin-monitoring-access'

type SocketUser = {
  id: string
  profileId: string
  role: AccountRole
}

type CandidatePayload = {
  sessionId: string
  candidate: Record<string, unknown>
}

let io: Server | null = null
const adapterClients: Array<typeof redis> = []
export const realtimeAdapterReady = () => adapterClients.length === 2 && adapterClients.every(client => client.status === 'ready')
export const realtimeConnectionCount = () => io?.engine.clientsCount

const teacherRoom = (teacherId: string) => `proctoring:teacher:${teacherId}`
const studentRoom = (studentId: string) => `proctoring:student:${studentId}`
const userRoom = (userId: string) => `user:${userId}`

function socketUser(socket: Socket): SocketUser {
  return socket.data.user as SocketUser
}

function getToken(socket: Socket) {
  const authToken = socket.handshake.auth?.token
  if (typeof authToken === 'string' && authToken.trim()) return authToken
  const header = socket.handshake.headers.authorization
  if (header?.startsWith('Bearer ')) return header.slice(7)
  return null
}

async function authenticateSocket(socket: Socket, next: (err?: Error) => void) {
  try {
    const token = getToken(socket)
    if (!token) throw new Error('Missing socket token')

    const payload = verifyAccessToken(token)
    if (await tokenBlacklist.isBlacklisted(payload.jti)) {
      throw new Error('Token has been revoked')
    }

    socket.data.user = {
      id: payload.sub,
      profileId: payload.profileId,
      role: payload.role,
    } satisfies SocketUser
    next()
  } catch (error) {
    next(error instanceof Error ? error : new Error('Socket authentication failed'))
  }
}

async function configureRedisAdapter(server: Server) {
  const pubClient = redis.duplicate()
  const subClient = redis.duplicate()
  try {
    await Promise.all([waitForRedisReady(pubClient), waitForRedisReady(subClient)])
    server.adapter(createAdapter(pubClient, subClient))
    adapterClients.push(pubClient, subClient)
    logger.info('Socket.IO Redis adapter connected')
  } catch (error) {
    pubClient.disconnect()
    subClient.disconnect()
    logger.error('Socket.IO Redis adapter unavailable', {
      error: error instanceof Error ? error.message : String(error),
    })
    if (process.env.PROCTORING_REDIS_ADAPTER_REQUIRED === 'true') throw error
  }
}

export async function stopProctoringRealtime() {
  const server = io
  io = null
  if (server) await new Promise<void>(resolve => server.close(() => resolve()))
  for (const client of adapterClients.splice(0)) client.disconnect()
}

export async function initProctoringRealtime(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: corsConfig.allowedOrigins,
      credentials: true,
    },
  })

  io.use(authenticateSocket)
  await configureRedisAdapter(io)
  setProctoringEmitter({
    emitToSchedule: (scheduleId, event, payload) => io?.to(scheduleRoom(scheduleId)).emit(event, payload),
    emitToAttempt: (attemptId, event, payload) => io?.to(attemptRoom(attemptId)).emit(event, payload),
    emitToTeacher: (teacherId, event, payload) => io?.to(teacherRoom(teacherId)).emit(event, payload),
    emitToStudent: (studentId, event, payload) => io?.to(studentRoom(studentId)).emit(event, payload),
    emitToUser: (userId, event, payload) => io?.to(userRoom(userId)).emit(event, payload),
    leaveAttemptRoom: (attemptId) => { void io?.in(attemptRoom(attemptId)).socketsLeave(attemptRoom(attemptId)) },
    emitToMonitoring: (event, payload) => io?.to('proctoring:monitoring').emit(event, payload),
  })

  io.on('connection', (socket) => {
    const user = socketUser(socket)
    void socket.join(userRoom(user.id))
    if (isTeacherRole(user.role)) void socket.join(teacherRoom(user.profileId))
    if (user.role === 'STUDENT') void socket.join(studentRoom(user.profileId))

    socket.on('monitoring:join', async (ack?: (data: { ok: boolean }) => void) => {
      try {
        await requireMonitoringSocketAccess(user)
        await socket.join('proctoring:monitoring')
        if (typeof ack === 'function') ack({ ok: true })
      } catch {
        if (typeof ack === 'function') ack({ ok: false })
      }
    })
    socket.on('monitoring:leave', () => { void socket.leave('proctoring:monitoring') })

    socket.on('proctoring:join_schedule', async ({ scheduleId }: { scheduleId: string }, ack?: (data: unknown) => void) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can join schedule rooms')
        const data = await teacherGrading.listLiveProctoringSessions(user.profileId, scheduleId)
        await socket.join(scheduleRoom(scheduleId))
        ack?.({ ok: true, data })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to join schedule' })
      }
    })

    socket.on('proctoring:leave_schedule', ({ scheduleId }: { scheduleId: string }) => {
      if (isTeacherRole(user.role)) void socket.leave(scheduleRoom(scheduleId))
    })

    socket.on('proctoring:join_attempt', async (
      { scheduleId, attemptId }: { scheduleId: string; attemptId: string },
      ack?: (data: unknown) => void,
    ) => {
      try {
        if (user.role !== 'STUDENT') throw new Error('Only students can join attempt rooms')
        const attempt = await studentTakeExam.requireLiveAttempt(scheduleId, attemptId, user.profileId)
        await joinStudentAttemptRoom(socket, attemptId)
        ack?.({ ok: true, deadlineAt: attempt.deadlineAt.toISOString() })
        for (const streamType of ['WEBCAM', 'SCREEN'] as const) {
          const pending = await live.getPendingStudentRequest(attemptId, scheduleId, streamType)
          if (pending) socket.emit('live:request', pending)
        }
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to join attempt' })
      }
    })

    socket.on('live:request_camera', async ({ attemptId }: { attemptId: string }, ack?: (data: unknown) => void) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can request live camera')
        if ((await io?.in(attemptRoom(attemptId)).fetchSockets())?.length === 0) throw new Error('Student is not connected to live proctoring')
        const session = await teacherGrading.requestLiveCamera(user.profileId, attemptId)
        io?.to(attemptRoom(attemptId)).emit('live:request', session)
        ack?.({ ok: true, data: session })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to request live camera' })
      }
    })

    socket.on('live:request_screen', async ({ attemptId }: { attemptId: string }, ack?: (data: unknown) => void) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can request live screen')
        if ((await io?.in(attemptRoom(attemptId)).fetchSockets())?.length === 0) throw new Error('Student is not connected to live proctoring')
        const session = await teacherGrading.requestLiveScreen(user.profileId, attemptId)
        io?.to(attemptRoom(attemptId)).emit('live:request', session)
        ack?.({ ok: true, data: session })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to request live screen' })
      }
    })

    socket.on('live:student_offer', async (
      { scheduleId, attemptId, sessionId, offer }: { scheduleId: string; attemptId: string; sessionId: string; offer: Record<string, unknown> },
      ack?: (data: unknown) => void,
    ) => {
      try {
        if (user.role !== 'STUDENT') throw new Error('Only students can publish live offers')
        const session = await studentTakeExam.submitLiveCameraOffer(scheduleId, attemptId, user.profileId, sessionId, offer)
        io?.to(teacherRoom(session.teacherId)).emit('live:offer', session)
        ack?.({ ok: true, data: session })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to submit live offer' })
      }
    })

    socket.on('live:teacher_answer', async (
      { sessionId, answer }: { sessionId: string; answer: Record<string, unknown> },
      ack?: (data: unknown) => void,
    ) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can answer live offers')
        const session = await teacherGrading.submitTeacherLiveAnswer(user.profileId, sessionId, answer)
        io?.to(attemptRoom(session.attemptId)).emit('live:answer', session)
        ack?.({ ok: true, data: session })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to submit live answer' })
      }
    })

    socket.on('live:student_candidate', async (
      { scheduleId, attemptId, sessionId, candidate }: CandidatePayload & { scheduleId: string; attemptId: string },
      ack?: (data: unknown) => void,
    ) => {
      try {
        if (user.role !== 'STUDENT') throw new Error('Only students can publish ICE candidates')
        await studentTakeExam.addStudentLiveCandidate(scheduleId, attemptId, user.profileId, sessionId, candidate)
        const session = await studentTakeExam.getStudentLiveSession(scheduleId, attemptId, user.profileId, sessionId)
        io?.to(teacherRoom(session.teacherId)).emit('live:student_candidate', { sessionId, candidate })
        ack?.({ ok: true })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to add ICE candidate' })
      }
    })

    socket.on('live:teacher_candidate', async ({ sessionId, candidate }: CandidatePayload, ack?: (data: unknown) => void) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can publish ICE candidates')
        await teacherGrading.addTeacherLiveCandidate(user.profileId, sessionId, candidate)
        const session = await teacherGrading.getTeacherLiveSession(user.profileId, sessionId)
        io?.to(attemptRoom(session.attemptId)).emit('live:teacher_candidate', { sessionId, candidate })
        ack?.({ ok: true })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to add ICE candidate' })
      }
    })

    socket.on('live:end', async ({ sessionId }: { sessionId: string }, ack?: (data: unknown) => void) => {
      try {
        const session = isTeacherRole(user.role)
          ? await teacherGrading.endTeacherLiveSession(user.profileId, sessionId)
          : null
        if (!session) throw new Error('Live session not found')
        io?.to(attemptRoom(session.attemptId)).to(teacherRoom(session.teacherId)).emit('live:ended', session)
        ack?.({ ok: true, data: session })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Unable to end live session' })
      }
    })

    socket.on('live:keepalive', async ({ sessionId }: { sessionId: string }, ack?: (data: unknown) => void) => {
      try {
        if (!isTeacherRole(user.role)) throw new Error('Only teachers can keep live sessions active')
        await teacherGrading.getTeacherLiveSession(user.profileId, sessionId)
        ack?.({ ok: true })
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Live session has ended' })
      }
    })
  })

  logger.info('Socket.IO proctoring gateway started')
  return io
}

export function emitProctoringEvent(scheduleId: string, event: string, payload: unknown) {
  io?.to(scheduleRoom(scheduleId)).emit(event, payload)
}

export function emitAttemptEvent(attemptId: string, event: string, payload: unknown) {
  io?.to(attemptRoom(attemptId)).emit(event, payload)
}
