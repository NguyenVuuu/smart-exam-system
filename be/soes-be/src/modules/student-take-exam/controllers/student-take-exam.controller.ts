import { NextFunction, Request, Response } from 'express'
import { examParamsSchema, startExamBodySchema, examAttemptParamsSchema, saveAnswerBodySchema, saveAnswerParamsSchema, sendHeartbeatParamsSchema, sendHeartbeatBodySchema, recordViolationBodySchema, endViolationBodySchema, endViolationParamsSchema, runCodeParamsSchema, runCodeBodySchema } from '../validators/student-take-exam.validator'
import { toStartExamResponseDto, toGetExamContentResponseDto, toSaveAnswerResponseDto, toSubmitExamResponseDto, toGetAttemptStatusResponseDto, toGetAttemptResultResponseDto, toSendHeartbeatResponseDto, toRecordViolationResponseDto, toRunCodeResponseDto } from '../mappers/student-take-exam.mapper'
import * as takeExamService from '../services/student-take-exam.service'
import { z } from 'zod'
import { clientRequestContext } from '../../../middlewares/auditRequestContext'

const liveSessionParamsSchema = examAttemptParamsSchema.extend({
  sessionId: z.string().uuid({ message: 'sessionId must be a valid UUID' }),
})
const liveSignalBodySchema = z.object({ signal: z.record(z.string(), z.unknown()) })
const liveCandidateBodySchema = z.object({ candidate: z.record(z.string(), z.unknown()) })
const liveCandidateQuerySchema = z.object({ from: z.coerce.number().int().min(0).optional().default(0) })

export async function startExam(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId } = examParamsSchema.parse(req.params)
    const { password, webcamConfirmed, webcamStatus, screenShareConfirmed, screenShareStatus, faceVerificationId } = startExamBodySchema.parse(req.body ?? {})
    const studentId    = req.user!.profileId

    const requestContext = clientRequestContext(req)
    const ipAddress = requestContext.ipAddress ?? 'unknown'
    const deviceInfo = requestContext.userAgent ?? 'unknown'

    const passwordParam = password ?? undefined

    const result = await takeExamService.startExam(
      scheduleId,
      studentId,
      req.user!.id,
      ipAddress,
      deviceInfo,
      passwordParam,
      webcamConfirmed,
      webcamStatus,
      screenShareConfirmed,
      screenShareStatus,
      faceVerificationId,
    )

    res.status(200).json({
      success: true,
      message: 'Exam started successfully',
      data:    toStartExamResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

// ─── API 2: Get Exam Content ──────────────────────────────────────────────────

export async function getExamContent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const studentId             = req.user!.profileId

    const faceVerificationId = z.string().uuid().optional().parse(req.get('X-Exam-Face-Grant'))
    const result = await takeExamService.getExamContent(scheduleId, attemptId, studentId, faceVerificationId)

    res.status(200).json({
      success: true,
      message: 'Exam loaded successfully',
      data:    toGetExamContentResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

// ─── API 3: Save Answer ───────────────────────────────────────────────────────

export async function saveAnswer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = saveAnswerParamsSchema.parse(req.params)
    const { questionId, answer } = saveAnswerBodySchema.parse(req.body)
    const studentId              = req.user!.profileId

    const result = await takeExamService.saveAnswer(
      scheduleId,
      attemptId,
      studentId,
      questionId,
      answer,
    )

    res.status(200).json({
      success: true,
      message: 'Answer saved successfully',
      data:    toSaveAnswerResponseDto(result.questionId, result.remainingSeconds),
    })
  } catch (err) {
    next(err)
  }
}


// ─── API 4: Submit Exam ───────────────────────────────────────────────────────

export async function submitExam(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const studentId             = req.user!.profileId

    const result = await takeExamService.submitExam(scheduleId, attemptId, studentId)

    res.status(200).json({
      success: true,
      message: 'Exam submitted successfully',
      data:    toSubmitExamResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

// ─── API 5: Get Attempt Status ────────────────────────────────────────────────

export async function getAttemptStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const studentId             = req.user!.profileId

    const result = await takeExamService.getAttemptStatus(scheduleId, attemptId, studentId)

    res.status(200).json({
      success: true,
      message: 'Attempt status loaded successfully',
      data:    toGetAttemptStatusResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

export async function getAttemptResult(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const result = await takeExamService.getAttemptResult(scheduleId, attemptId, req.user!.profileId)
    res.status(200).json({
      success: true,
      message: 'Attempt result loaded successfully',
      data: toGetAttemptResultResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}


// ─── API 6: Send Heartbeat ───────────────────────────────────────────────────

export async function sendHeartbeat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = sendHeartbeatParamsSchema.parse(req.params)
    const { webcamStatus, screenShareStatus } = sendHeartbeatBodySchema.parse(req.body ?? {})
    const studentId = req.user!.profileId

    const result = await takeExamService.sendHeartbeat(scheduleId, attemptId, studentId, { webcamStatus, screenShareStatus }, clientRequestContext(req).ipAddress)

    res.status(200).json({
      success: true,
      message: 'Heartbeat received',
      data: toSendHeartbeatResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

// ─── API 7: Run Code ───────────────────────────────────────────────────────────

export async function recordViolation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const body = recordViolationBodySchema.parse(req.body)
    const evidenceFiles = Array.isArray(req.files) ? req.files : []
    const result = await takeExamService.recordViolation(scheduleId, attemptId, req.user!.profileId, body, evidenceFiles)

    res.status(201).json({
      success: true,
      message: 'Violation recorded',
      data: toRecordViolationResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

export async function endViolation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, violationId } = endViolationParamsSchema.parse(req.params)
    endViolationBodySchema.parse(req.body ?? {})
    const result = await takeExamService.endViolation(scheduleId, attemptId, req.user!.profileId, violationId)

    res.status(200).json({
      success: true,
      message: 'Violation ended',
      data: toRecordViolationResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

export async function runCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, questionId } = runCodeParamsSchema.parse(req.params)
    const { sourceCode } = runCodeBodySchema.parse(req.body)
    const studentId = req.user!.profileId

    const result = await takeExamService.runCode(
      scheduleId,
      attemptId,
      questionId,
      studentId,
      sourceCode,
    )

    const message = result.compilationStatus === 'COMPILE_ERROR' 
      ? 'Compilation failed'
      : 'Code executed successfully'

    res.status(200).json({
      success: true,
      message,
      data: toRunCodeResponseDto(result),
    })
  } catch (err) {
    next(err)
  }
}

export async function getPendingLiveCameraRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId } = examAttemptParamsSchema.parse(req.params)
    const result = await takeExamService.getPendingLiveCameraRequest(scheduleId, attemptId, req.user!.profileId)
    res.status(200).json({ success: true, message: 'Live camera request loaded', data: result })
  } catch (err) {
    next(err)
  }
}

export async function submitLiveCameraOffer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, sessionId } = liveSessionParamsSchema.parse(req.params)
    const { signal } = liveSignalBodySchema.parse(req.body)
    const result = await takeExamService.submitLiveCameraOffer(scheduleId, attemptId, req.user!.profileId, sessionId, signal)
    res.status(200).json({ success: true, message: 'Live camera offer submitted', data: result })
  } catch (err) {
    next(err)
  }
}

export async function getStudentLiveSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, sessionId } = liveSessionParamsSchema.parse(req.params)
    const result = await takeExamService.getStudentLiveSession(scheduleId, attemptId, req.user!.profileId, sessionId)
    res.status(200).json({ success: true, message: 'Live camera session loaded', data: result })
  } catch (err) {
    next(err)
  }
}

export async function addStudentLiveCandidate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, sessionId } = liveSessionParamsSchema.parse(req.params)
    const { candidate } = liveCandidateBodySchema.parse(req.body)
    const result = await takeExamService.addStudentLiveCandidate(scheduleId, attemptId, req.user!.profileId, sessionId, candidate)
    res.status(201).json({ success: true, message: 'Live camera candidate submitted', data: result })
  } catch (err) {
    next(err)
  }
}

export async function getStudentLiveCandidates(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, sessionId } = liveSessionParamsSchema.parse(req.params)
    const { from } = liveCandidateQuerySchema.parse(req.query)
    const result = await takeExamService.getStudentLiveCandidates(scheduleId, attemptId, req.user!.profileId, sessionId, from)
    res.status(200).json({ success: true, message: 'Live camera candidates loaded', data: result })
  } catch (err) {
    next(err)
  }
}

export async function endStudentLiveSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { scheduleId, attemptId, sessionId } = liveSessionParamsSchema.parse(req.params)
    const result = await takeExamService.endStudentLiveSession(scheduleId, attemptId, req.user!.profileId, sessionId)
    res.status(200).json({ success: true, message: 'Live camera session ended', data: result })
  } catch (err) {
    next(err)
  }
}
