import { apiClient as axios } from '../../../api/axios'
import type {
  TakeExamQuestion,
  TakeExamQuestionType,
  TakeExamSession,
} from '../types/take-exam.types'

interface BaseResponse<T> {
  success: boolean
  message: string
  data: T
}

export interface StartExamRequest {
  faceVerificationId?: string
  password?: string
  webcamConfirmed?: boolean
  webcamStatus?: ExamSessionWebcamStatus
  screenShareConfirmed?: boolean
  screenShareStatus?: ExamSessionScreenShareStatus
}

export interface StartExamResponse {
  attemptId: string
  startedAt: string
  deadlineAt: string
  remainingSeconds: number
}

export interface SaveAnswerPayload {
  questionId: string
  answer: string | string[]
}

export interface SubmitExamResponse {
  totalScore?: number
}

export interface AttemptResult {
  available: boolean
  releaseMode: 'IMMEDIATE' | 'MANUAL' | 'SCHEDULED' | 'NEVER'
  releaseAt: string | null
  score: number | null
  maxScore: number | null
  reviewPolicy: 'NONE' | 'SCORE_ONLY' | 'ANSWERS_NO_KEY' | 'FULL_AFTER_RELEASE' | null
  reviewAvailable: boolean
  reviewAvailableAt: string | null
  reviewConsumed: boolean
  reason: 'AVAILABLE' | 'GRADING' | 'PENDING_RELEASE' | 'NEVER'
  reviewItems: AttemptReviewItem[]
  scoreAdjustments: Array<{
    questions?: import('../types/score-adjustment.types').StudentAdjustedQuestion[]
    detailsAvailableAt?: string | null
    id: string
    adjustmentType: 'SYSTEM_ERROR' | 'VIOLATION' | 'MANUAL_REVIEW' | 'GRADE_APPEAL' | 'OTHER'
    previousScore: number
    newScore: number
    reason: string
    evidenceUrls: string[]
    adjustedBy: string
    adjustedAt: string
  }>
}

export interface GradeAppeal {
  id: string
  attemptId: string
  reason: string
  status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'
  teacherReply: string | null
  handledAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AttemptReviewOption {
  id: string
  content: string
  isCorrect?: boolean
}

export interface AttemptReviewItem {
  questionId: string
  orderIndex: number
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'PROGRAMMING'
  content: string
  points: number
  score: number | null
  isCorrect: boolean | null
  selectedOptionIds?: string[]
  draftSourceCode?: string | null
  options?: AttemptReviewOption[]
  correctOptionIds?: string[]
  explanation?: string | null
}

export type ExamViolationType =
  | 'TAB_SWITCH'
  | 'FULLSCREEN_EXIT'
  | 'NO_FACE'
  | 'MULTIPLE_FACES'
  | 'INACTIVITY'
  | 'LOOKING_AWAY'
  | 'PHONE_DETECTED'
  | 'COPY_PASTE'
  | 'RIGHT_CLICK'
  | 'CAMERA_BLOCKED'
  | 'CAMERA_DISCONNECTED'
  | 'CAMERA_PERMISSION_DENIED'
  | 'SCREEN_SHARE_STOPPED'
  | 'SCREEN_PERMISSION_DENIED'
  | 'PROCTOR_WEBCAM_CAPTURE'
  | 'PROCTOR_SCREEN_CAPTURE'

export type ExamViolationSeverity = 'LOW' | 'MEDIUM' | 'HIGH'

export type ExamSessionWebcamStatus = 'NOT_REQUIRED' | 'PENDING_PERMISSION' | 'ACTIVE' | 'DISCONNECTED' | 'PERMISSION_DENIED' | 'BLOCKED'
export type ExamSessionScreenShareStatus = 'NOT_REQUIRED' | 'PENDING_PERMISSION' | 'ACTIVE' | 'STOPPED' | 'PERMISSION_DENIED'

export interface SendHeartbeatPayload {
  webcamStatus?: ExamSessionWebcamStatus
  screenShareStatus?: ExamSessionScreenShareStatus
  visionStatus?: 'READY' | 'RECOVERING' | 'UNAVAILABLE'
}

export interface RecordViolationPayload {
  violationType: ExamViolationType
  severity: ExamViolationSeverity
  description?: string
  detectedAt?: string
  evidenceFiles?: File[]
  metadata?: PhoneDetectionMetadata
}

export interface PhoneDetectionMetadata {
  model: 'efficientdet_lite0' | 'yolo11n' | 'yolo11n-devices'
  modelVersion?: string
  category: 'cell phone' | 'handheld device'
  confidence: number
  boundingBox: { originX: number; originY: number; width: number; height: number }
  frameWidth: number
  frameHeight: number
  capturedAt: string
  observedDurationMs: number
}

export interface RecordViolationResponse {
  id: string
  violationType: ExamViolationType
  severity: ExamViolationSeverity
  detectedAt: string
  endedAt?: string | null
  durationSeconds?: number | null
  evidenceUrls: string[]
}

export interface LiveCameraSession {
  id: string
  attemptId: string
  scheduleId: string
  streamType?: 'WEBCAM' | 'SCREEN'
  status: 'REQUESTED' | 'OFFERED' | 'CONNECTED' | 'ENDED'
  offer: RTCSessionDescriptionInit | null
  answer: RTCSessionDescriptionInit | null
  studentCandidateCount: number
  teacherCandidateCount: number
  updatedAt: string
}

// ─── Run code (programming questions) ────────────────────────────────────────

export interface RunCodeTestCase {
  testCaseId: string
  isSample: true
  status: 'PASSED' | 'WRONG_ANSWER' | 'RUNTIME_ERROR' | 'TIME_LIMIT_EXCEEDED' | 'MEMORY_LIMIT_EXCEEDED' | 'SYSTEM_ERROR'
  input: string
  expectedOutput: string
  actualOutput: string | null
  executionTimeMs: number
  memoryUsedKb: number
}

export interface RunCodeResponse {
  questionId: string
  remainingSeconds: number
  isOnline: boolean
  compilationStatus: 'COMPILED' | 'COMPILE_ERROR'
  compilerOutput: string | null
  runtimeError: string | null
  hasSystemError: boolean
  summary: {
    passedCount: number
    totalCount: number
    message: string
  }
  hiddenTestCaseCount: number
  testCases: RunCodeTestCase[]
}

export interface AttemptStatus {
  attemptId: string
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_SUBMITTED' | 'GRADING' | 'GRADED' | 'PUBLISHED' | 'EXPIRED' | 'INVALIDATED'
  startedAt: string
  deadlineAt: string
  submittedAt: string | null
  endedBy: 'STUDENT' | 'TIMEOUT' | 'SYSTEM' | 'PROCTOR' | null
  invalidationReason: string | null
  forceSubmitReason: string | null
  remainingSeconds: number
  lastSavedAt: string | null
  isOnline: boolean
  answeredCount: number
  totalQuestionCount: number
}

const BASE_URL = '/student/exam-schedules'

let activeFaceEntry: { scheduleId: string; attemptId: string; grantId: string } | null = null

export function setActiveFaceEntry(scheduleId: string, attemptId: string, grantId: string) {
  activeFaceEntry = { scheduleId, attemptId, grantId }
}

export function clearActiveFaceEntry(grantId: string) {
  if (activeFaceEntry?.grantId === grantId) activeFaceEntry = null
}

axios.interceptors.request.use((config) => {
  if (!activeFaceEntry) return config
  const attemptPath = `${BASE_URL}/${activeFaceEntry.scheduleId}/attempts/${activeFaceEntry.attemptId}`
  if (config.url === attemptPath || config.url?.startsWith(`${attemptPath}/`)) {
    config.headers.set('X-Exam-Face-Grant', activeFaceEntry.grantId)
  }
  return config
})

interface ApiExamIntegritySettings {
  enableTabLock?: boolean
  enableWebcam?: boolean
  enableScreenMonitoring?: boolean
  requireFullscreen?: boolean
  blockCopyPaste?: boolean
  blockRightClick?: boolean
}

// Raw question shape returned by GET /student/exam-schedules/:scheduleId/attempts/:attemptId
interface ApiTakeExamQuestion {
  id: string
  orderIndex: number
  content: string
  type: string
  points: number
  options?: { id: string; content: string }[]
  answer?: string[]
  draftSourceCode?: string | null
  language?: string
  solutionRequirements?: string | null
  loopRequirement?: string | null
  programmingConfig?: {
    timeLimitMs: number
    memoryLimitMb: number
    maxCodeSizeKb: number
  }
}

function toTakeExamQuestion(q: ApiTakeExamQuestion): TakeExamQuestion {
  const type: TakeExamQuestionType = q.type === 'PROGRAMMING' ? 'CODING' : q.type as TakeExamQuestionType
  const isCoding = type === 'CODING'

  return {
    id: q.id,
    orderIndex: q.orderIndex,
    type,
    content: q.content,
    points: q.points,
    language: isCoding ? (q.language as TakeExamQuestion['language']) : undefined,
    solutionRequirements: isCoding ? q.solutionRequirements : undefined,
    loopRequirement: isCoding ? q.loopRequirement : undefined,
    programmingConfig: isCoding ? q.programmingConfig : undefined,
    options: isCoding ? undefined : q.options,
    answer: isCoding
      ? (q.draftSourceCode ?? undefined)
      : q.answer && q.answer.length > 0
        ? (type === 'MULTIPLE_CHOICE' ? q.answer : q.answer[0])
        : undefined,
  }
}

export const takeExamApi = {
  startExam: async (scheduleId: string, data?: StartExamRequest): Promise<StartExamResponse> => {
    const response = await axios.post<BaseResponse<StartExamResponse>>(`${BASE_URL}/${scheduleId}/start`, data ?? {})
    return response.data.data
  },

  getExamAttempt: async (scheduleId: string, attemptId: string, faceVerificationId?: string): Promise<TakeExamSession> => {
    const response = await axios.get<BaseResponse<{
      attemptId: string
      title: string
      durationMinutes: number
      remainingSeconds: number
      deadlineAt: string
      integritySettings?: ApiExamIntegritySettings
      questions: ApiTakeExamQuestion[]
    }>>(`${BASE_URL}/${scheduleId}/attempts/${attemptId}`, {
      headers: faceVerificationId ? { 'X-Exam-Face-Grant': faceVerificationId } : undefined,
    })
    const data = response.data.data
    return {
      ...data,
      integritySettings: {
        enableTabLock: data.integritySettings?.enableTabLock ?? false,
        enableWebcam: data.integritySettings?.enableWebcam ?? false,
        enableScreenMonitoring: data.integritySettings?.enableScreenMonitoring ?? false,
        requireFullscreen: data.integritySettings?.requireFullscreen ?? false,
        blockCopyPaste: data.integritySettings?.blockCopyPaste ?? true,
        blockRightClick: data.integritySettings?.blockRightClick ?? true,
      },
      questions: data.questions.map(toTakeExamQuestion),
    }
  },

  saveAnswer: async (scheduleId: string, attemptId: string, answer: SaveAnswerPayload): Promise<void> => {
    await axios.put(`${BASE_URL}/${scheduleId}/attempts/${attemptId}/answers`, answer)
  },

  submitExam: async (scheduleId: string, attemptId: string): Promise<SubmitExamResponse> => {
    const response = await axios.post<BaseResponse<SubmitExamResponse>>(`${BASE_URL}/${scheduleId}/attempts/${attemptId}/submit`)
    return response.data.data
  },

  sendHeartbeat: async (scheduleId: string, attemptId: string, data?: SendHeartbeatPayload): Promise<void> => {
    await axios.post<BaseResponse<null>>(`${BASE_URL}/${scheduleId}/attempts/${attemptId}/heartbeat`, data ?? {})
  },

  recordViolation: async (scheduleId: string, attemptId: string, data: RecordViolationPayload): Promise<RecordViolationResponse> => {
    const evidenceFiles = data.evidenceFiles ?? []
    if (evidenceFiles.length === 0) {
      const response = await axios.post<BaseResponse<RecordViolationResponse>>(`${BASE_URL}/${scheduleId}/attempts/${attemptId}/violations`, data)
      return response.data.data
    }

    const formData = new FormData()
    formData.append('violationType', data.violationType)
    formData.append('severity', data.severity)
    if (data.description) formData.append('description', data.description)
    if (data.detectedAt) formData.append('detectedAt', data.detectedAt)
    if (data.metadata) formData.append('metadata', JSON.stringify(data.metadata))
    evidenceFiles.forEach((file) => formData.append('evidence', file, file.name))

    const response = await axios.post<BaseResponse<RecordViolationResponse>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/violations`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    )
    return response.data.data
  },

  endViolation: async (scheduleId: string, attemptId: string, violationId: string, endedAt?: string): Promise<RecordViolationResponse> => {
    const response = await axios.patch<BaseResponse<RecordViolationResponse>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/violations/${violationId}/end`,
      { endedAt },
    )
    return response.data.data
  },

  getAttemptStatus: async (scheduleId: string, attemptId: string): Promise<AttemptStatus> => {
    const response = await axios.get<BaseResponse<AttemptStatus>>(`${BASE_URL}/${scheduleId}/attempts/${attemptId}/status`)
    return response.data.data
  },

  getAttemptResult: async (scheduleId: string, attemptId: string): Promise<AttemptResult> => {
    const response = await axios.get<BaseResponse<AttemptResult>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/result`,
    )
    return response.data.data
  },

  listGradeAppeals: async (scheduleId: string, attemptId: string): Promise<GradeAppeal[]> => {
    const response = await axios.get<BaseResponse<{ items: GradeAppeal[] }>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/appeals`,
    )
    return response.data.data.items
  },

  createGradeAppeal: async (
    scheduleId: string,
    attemptId: string,
    data: { reason: string },
  ): Promise<GradeAppeal> => {
    const response = await axios.post<BaseResponse<GradeAppeal>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/appeals`,
      data,
    )
    return response.data.data
  },

  runCode: async (scheduleId: string, attemptId: string, questionId: string, sourceCode: string): Promise<RunCodeResponse> => {
    const response = await axios.post<BaseResponse<RunCodeResponse>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/questions/${questionId}/run`,
      { sourceCode },
    )
    return response.data.data
  },

  getPendingLiveCameraRequest: async (scheduleId: string, attemptId: string): Promise<LiveCameraSession | null> => {
    const response = await axios.get<BaseResponse<LiveCameraSession | null>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/request`,
    )
    return response.data.data
  },

  getStudentLiveSession: async (scheduleId: string, attemptId: string, sessionId: string): Promise<LiveCameraSession> => {
    const response = await axios.get<BaseResponse<LiveCameraSession>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/${sessionId}`,
    )
    return response.data.data
  },

  submitLiveCameraOffer: async (scheduleId: string, attemptId: string, sessionId: string, signal: RTCSessionDescriptionInit): Promise<void> => {
    await axios.post<BaseResponse<LiveCameraSession>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/${sessionId}/offer`,
      { signal },
    )
  },

  addStudentLiveCandidate: async (scheduleId: string, attemptId: string, sessionId: string, candidate: RTCIceCandidateInit): Promise<void> => {
    await axios.post<BaseResponse<{ ok: true }>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/${sessionId}/ice-candidates`,
      { candidate },
    )
  },

  getStudentLiveCandidates: async (
    scheduleId: string,
    attemptId: string,
    sessionId: string,
    from: number,
  ): Promise<{ candidates: RTCIceCandidateInit[]; nextCursor: number }> => {
    const response = await axios.get<BaseResponse<{ candidates: RTCIceCandidateInit[]; nextCursor: number }>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/${sessionId}/ice-candidates`,
      { params: { from } },
    )
    return response.data.data
  },

  endStudentLiveSession: async (scheduleId: string, attemptId: string, sessionId: string): Promise<void> => {
    await axios.delete<BaseResponse<LiveCameraSession>>(
      `${BASE_URL}/${scheduleId}/attempts/${attemptId}/live/${sessionId}`,
    )
  },
}
