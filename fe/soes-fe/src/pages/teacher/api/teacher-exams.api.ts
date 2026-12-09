import { apiClient } from '../../../api/axios'
import type {
  TeacherExamDetailDto, TeacherExamDto, TeacherExamPayload,
  TeacherExamDefaultsDto, TeacherExamScheduleDto, TeacherExamSchedulePayload,
  TeacherSubmissionPage,
} from '../types/teacher-exam-api.types'
import type { CameraReportRecord, ProctoringSessionRecord, ViolationRecord } from '../types/teacher-exam.types'
import type { Question } from '../types/teacher-question-bank.types'

interface ApiResponse<T> { success: boolean; data: T }
export interface TeacherPaginationMeta {
  page: number
  pageSize: number
  totalItems: number
  totalPages: number
}

export interface TeacherViolationPage {
  items: ViolationRecord[]
  pagination: TeacherPaginationMeta
}

export async function getTeacherExams() {
  const response = await apiClient.get<ApiResponse<{ items: TeacherExamDto[] }>>('/teacher/exams', {
    params: { page: 1, pageSize: 100 },
  })
  return response.data.data.items
}

export async function getTeacherExam(id: string) {
  const response = await apiClient.get<ApiResponse<TeacherExamDetailDto>>(`/teacher/exams/${id}`)
  return response.data.data
}

export async function copyTeacherExam(id: string) {
  const response = await apiClient.post<ApiResponse<TeacherExamDto>>(`/teacher/exams/${id}/copy`)
  return response.data.data
}

export const deleteTeacherExam = (id: string) => apiClient.delete(`/teacher/exams/${id}`)

export async function createTeacherExam(payload: TeacherExamPayload) {
  const response = await apiClient.post<ApiResponse<TeacherExamDto>>('/teacher/exams', payload)
  return response.data.data
}

export interface AutoGenerateTeacherExamPayload {
  title: string
  description?: string | null
  subjectId: string
  semesterId: string
  type: TeacherExamPayload['type']
  format: TeacherExamPayload['format']
  defaultDurationMinutes: number
  totalPoints: number
  pickMode: 'AUTO' | 'MANUAL'
  sourceScope: 'PERSONAL' | 'SHARED' | 'BOTH'
  matrix: { easy: number; medium: number; hard: number }
  selectedQuestionIds: string[]
}

export async function autoGenerateTeacherExam(payload: AutoGenerateTeacherExamPayload) {
  const response = await apiClient.post<ApiResponse<TeacherExamDetailDto>>('/teacher/exams/auto-generate', payload)
  return response.data.data
}

export async function updateTeacherExam(id: string, payload: TeacherExamPayload) {
  const response = await apiClient.put<ApiResponse<TeacherExamDto>>(`/teacher/exams/${id}`, payload)
  return response.data.data
}

type ExamQuestionPlacement = { points: number; sectionId?: string }
export type TeacherExamQuestionInput = ExamQuestionPlacement & (
  | { source: 'QUESTION_BANK'; questionId: string }
  | { source: 'INLINE'; question: {
      solutionRequirements?: string | null; loopRequirement?: string | null
      title: string; content: string; explanation?: string | null
      type: Question['type']; difficulty: Question['difficulty']
      topicIds?: string[]
      language?: Question['programmingLanguage'] | null
      options: Array<{ content: string; isCorrect: boolean }>
      programmingConfig?: { timeLimitMs: number; memoryLimitMb: number; maxCodeSizeKb: number } | null
      testCases: Array<{ input: string; expectedOutput: string; isHidden: boolean }>
    } }
)
export const replaceTeacherExamQuestions = (id: string, items: TeacherExamQuestionInput[]) =>
  apiClient.put(`/teacher/exams/${id}/questions`, { items })

export const submitTeacherExam = (id: string) => apiClient.post(`/teacher/exams/${id}/submit`)

export interface ExamIntegrityResult {
  examId: string
  status: 'VALID' | 'TAMPERED' | 'NOT_ANCHORED' | 'BLOCKCHAIN_UNAVAILABLE'
  currentHash: string
  onChainHash: string | null
  contentHashMatch: boolean
  blockchainTxHash: string | null
  etherscanUrl: string | null
  anchoredAt: string | null
  message: string
}

export const verifyTeacherExamIntegrity = (id: string) =>
  apiClient.get<ApiResponse<ExamIntegrityResult>>(`/teacher/exams/${id}/integrity`)
    .then(({ data }) => data.data)

export const lockTeacherExamDistribution = (id: string) =>
  apiClient.post<ApiResponse<TeacherExamDto>>(`/teacher/exams/${id}/distribution-lock`).then(({ data }) => data.data)

export const unlockTeacherExamDistribution = (id: string) =>
  apiClient.delete<ApiResponse<TeacherExamDto>>(`/teacher/exams/${id}/distribution-lock`).then(({ data }) => data.data)

export const updateTeacherExamStudentVisibility = (
  id: string,
  visibility: TeacherExamDto['studentVisibility'],
) => apiClient.patch<ApiResponse<TeacherExamDto>>(
  `/teacher/exams/${id}/student-visibility`,
  { visibility },
).then(({ data }) => data.data)

export const getTeacherExamSchedules = (examId: string) =>
  apiClient.get<ApiResponse<TeacherExamScheduleDto[]>>(`/teacher/exams/${examId}/schedules`).then(({ data }) => data.data)

export const getTeacherExamDefaults = () =>
  apiClient.get<ApiResponse<TeacherExamDefaultsDto>>('/teacher/system-settings/exam-defaults')
    .then(({ data }) => data.data)

export const createTeacherExamSchedule = (examId: string, payload: TeacherExamSchedulePayload) =>
  apiClient.post<ApiResponse<TeacherExamScheduleDto>>(`/teacher/exams/${examId}/schedules`, payload).then(({ data }) => data.data)

export const updateTeacherExamSchedule = (examId: string, scheduleId: string, payload: TeacherExamSchedulePayload) =>
  apiClient.put<ApiResponse<TeacherExamScheduleDto>>(`/teacher/exams/${examId}/schedules/${scheduleId}`, payload).then(({ data }) => data.data)

export const cancelTeacherExamSchedule = (examId: string, scheduleId: string, reason: string) =>
  apiClient.post<ApiResponse<TeacherExamScheduleDto>>(`/teacher/exams/${examId}/schedules/${scheduleId}/cancel`, { reason }).then(({ data }) => data.data)

export const createTeacherMakeupSchedule = (
  examId: string,
  scheduleId: string,
  payload: {
    studentIds: string[]
    makeupExamId?: string | null
    startTime: string
    endTime: string
    durationMinutes: number
    password?: string | null
    enableTabLock: boolean
    requireFullscreen: boolean
    enableWebcam: boolean
    enableScreenMonitoring: boolean
    blockCopyPaste: boolean
    blockRightClick: boolean
  },
) => apiClient.post<ApiResponse<TeacherExamScheduleDto>>(
  `/teacher/exams/${examId}/schedules/${scheduleId}/makeup`,
  payload,
).then(({ data }) => data.data)

export interface MakeupEligibility {
  eligible: boolean
  reason: 'not_found' | 'already_published' | 'deadline_passed' | 'makeup_exists' | null
  deadline?: string
  existingMakeup?: {
    id: string
    status: string
    startTime: string
    endTime: string
  }
}

export const getTeacherMakeupEligibility = (examId: string, scheduleId: string) =>
  apiClient.get<ApiResponse<MakeupEligibility>>(
    `/teacher/exams/${examId}/schedules/${scheduleId}/makeup-eligibility`,
  ).then(({ data }) => data.data)

export const getTeacherExamsBySubject = (subjectId: string) =>
  apiClient.get<ApiResponse<{ items: TeacherExamDto[]; pagination: unknown }>>('/teacher/exams', {
    params: { subjectId, pageSize: 100 },
  }).then(({ data }) => data.data.items)

export const getTeacherExamSubmissions = (examId: string, scheduleId: string, page: number, pageSize = 10) =>
  apiClient.get<ApiResponse<TeacherSubmissionPage>>(`/teacher/exams/${examId}/schedules/${scheduleId}/submissions`, {
    params: { page, pageSize },
  }).then(({ data }) => data.data)

export async function getAllTeacherExamSubmissions(examId: string, scheduleId: string) {
  const pageSize = 100
  const firstPage = await getTeacherExamSubmissions(examId, scheduleId, 1, pageSize)
  if (firstPage.pagination.totalPages <= 1) return firstPage.items
  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.totalPages - 1 }, (_, index) =>
      getTeacherExamSubmissions(examId, scheduleId, index + 2, pageSize),
    ),
  )
  return [firstPage, ...remainingPages].flatMap((page) => page.items)
}

export const getTeacherExamViolations = (
  examId: string,
  scheduleId: string,
  params: { page?: number; pageSize?: number; studentId?: string } = {},
) =>
  apiClient.get<ApiResponse<TeacherViolationPage>>(`/teacher/exams/${examId}/schedules/${scheduleId}/violations`, {
    params: {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      ...(params.studentId && { studentId: params.studentId }),
    },
  }).then(({ data }) => data.data)

export const getTeacherProctoringSessions = (examId: string, scheduleId: string) =>
  apiClient.get<ApiResponse<{ items: ProctoringSessionRecord[] }>>(`/teacher/exams/${examId}/schedules/${scheduleId}/proctoring-sessions`)
    .then(({ data }) => data.data.items)

export const getTeacherLiveProctoringSessions = (scheduleId: string) =>
  apiClient.get<ApiResponse<{
    schedule: {
      id: string
      examId: string
      title: string
      startTime: string
      endTime: string
      effectiveEndTime?: string
      activeExtendedCount?: number
      hasActiveExtendedAttempts?: boolean
    }
    items: ProctoringSessionRecord[]
  }>>(
    `/teacher/proctoring/schedules/${scheduleId}/sessions`,
  ).then(({ data }) => data.data)

export interface PendingFaceManualReview {
  studentId: string
  studentCode: string
  studentName: string
  failedAttempts: number
  enrollmentImageAvailable: boolean
  latestFailedImageAt: string | null
}

export const getPendingFaceManualReviews = (scheduleId: string) =>
  apiClient.get<ApiResponse<PendingFaceManualReview[]>>(`/teacher/exam-schedules/${scheduleId}/face/manual-reviews`)
    .then(({ data }) => data.data)

export const approveFaceManualEntry = (scheduleId: string, studentId: string, reason: string) =>
  apiClient.post(`/teacher/exam-schedules/${scheduleId}/students/${studentId}/face/manual-approval`, { reason })

export const getFaceReviewImage = (scheduleId: string, studentId: string, kind: 'enrollment' | 'latest-failed') =>
  apiClient.get<Blob>(`/teacher/exam-schedules/${scheduleId}/students/${studentId}/face/review-image/${kind}`, { responseType: 'blob' })
    .then(({ data }) => data)

export const getTeacherLiveProctoringViolations = (
  scheduleId: string,
  params: {
    page?: number
    pageSize?: number
    keyword?: string
    studentId?: string
    violationType?: ViolationRecord['type']
  } = {},
) =>
  apiClient.get<ApiResponse<TeacherViolationPage>>(
    `/teacher/proctoring/schedules/${scheduleId}/violations`,
    {
      params: {
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 10,
        keyword: params.keyword,
        studentId: params.studentId,
        violationType: params.violationType,
      },
    },
  ).then(({ data }) => data.data)

export interface TeacherLiveCameraSession {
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

export const startTeacherLiveCamera = (attemptId: string) =>
  apiClient.post<ApiResponse<TeacherLiveCameraSession>>(`/teacher/proctoring/attempts/${attemptId}/live/start`)
    .then(({ data }) => data.data)

export const startTeacherLiveScreen = (attemptId: string) =>
  apiClient.post<ApiResponse<TeacherLiveCameraSession>>(`/teacher/proctoring/attempts/${attemptId}/live/screen/start`)
    .then(({ data }) => data.data)

export const captureTeacherLiveEvidence = (attemptId: string, streamType: 'WEBCAM' | 'SCREEN', file: File) => {
  const formData = new FormData()
  formData.append('evidence', file)
  return apiClient.post<ApiResponse<ViolationRecord>>(
    `/teacher/proctoring/attempts/${attemptId}/live/${streamType}/capture`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  ).then(({ data }) => data.data)
}

export interface TeacherExtendAttemptTimeResult {
  attemptId: string
  extraMinutes: number
  newDeadline: string
  studentName: string
  reason: string
}

export const extendTeacherAttemptTime = (
  attemptId: string,
  extraMinutes: number,
  reason: string,
) => apiClient.post<ApiResponse<TeacherExtendAttemptTimeResult>>('/teacher/proctoring/extend-time', {
  attemptId,
  extraMinutes,
  reason,
}).then(({ data }) => data.data)

export const getTeacherLiveCameraSession = (sessionId: string) =>
  apiClient.get<ApiResponse<TeacherLiveCameraSession>>(`/teacher/proctoring/live/${sessionId}`)
    .then(({ data }) => data.data)

export const submitTeacherLiveCameraAnswer = (sessionId: string, signal: RTCSessionDescriptionInit) =>
  apiClient.post<ApiResponse<TeacherLiveCameraSession>>(`/teacher/proctoring/live/${sessionId}/answer`, { signal })
    .then(({ data }) => data.data)

export const addTeacherLiveCameraCandidate = (sessionId: string, candidate: RTCIceCandidateInit) =>
  apiClient.post<ApiResponse<{ ok: true }>>(`/teacher/proctoring/live/${sessionId}/ice-candidates`, { candidate })
    .then(({ data }) => data.data)

export const getTeacherLiveCameraCandidates = (sessionId: string, from: number) =>
  apiClient.get<ApiResponse<{ candidates: RTCIceCandidateInit[]; nextCursor: number }>>(
    `/teacher/proctoring/live/${sessionId}/ice-candidates`,
    { params: { from } },
  ).then(({ data }) => data.data)

export const endTeacherLiveCamera = (sessionId: string) =>
  apiClient.delete<ApiResponse<TeacherLiveCameraSession>>(`/teacher/proctoring/live/${sessionId}`)
    .then(({ data }) => data.data)

export const getTeacherCameraReport = (examId: string, scheduleId: string) =>
  apiClient.get<ApiResponse<{ items: CameraReportRecord[] }>>(`/teacher/exams/${examId}/schedules/${scheduleId}/camera-report`)
    .then(({ data }) => data.data.items)

export const reviewTeacherViolation = (
  examId: string,
  scheduleId: string,
  violationId: string,
  payload: { reviewStatus: 'PENDING' | 'REVIEWED' | 'CONFIRMED' | 'DISMISSED' | 'WARNED'; reviewNote?: string | null },
) => apiClient.patch(`/teacher/exams/${examId}/schedules/${scheduleId}/violations/${violationId}/review`, payload)

export interface TeacherGradeAppeal {
  id: string
  reason: string
  status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'
  teacherReply: string | null
  handledAt: string | null
  createdAt: string
  updatedAt: string
  attemptId: string
  student: { id: string; studentCode: string; fullName: string }
  exam: {
    examId: string
    scheduleId: string
    courseOfferingId: string
    title: string
    scheduleTitle: string
    score: number | null
    maxScore: number
    submittedAt: string | null
  }
}

export interface TeacherGradeAppealFilters {
  subjects: Array<{ id: string; code: string; name: string }>
  exams: Array<{ id: string; title: string; subjectId: string }>
}

export const getTeacherGradeAppeals = (params: { status?: TeacherGradeAppeal['status'] | 'ALL'; subjectId?: string; examId?: string; page?: number; pageSize?: number } = {}) =>
  apiClient.get<ApiResponse<{ items: TeacherGradeAppeal[]; openCount: number; filters: TeacherGradeAppealFilters; pagination: TeacherPaginationMeta }>>('/teacher/grade-appeals', {
    params: { status: params.status ?? 'ALL', subjectId: params.subjectId, examId: params.examId, page: params.page ?? 1, pageSize: params.pageSize ?? 20 },
  }).then(({ data }) => data.data)

export const getTeacherGradeAppeal = (appealId: string) =>
  apiClient.get<ApiResponse<TeacherGradeAppeal>>(`/teacher/grade-appeals/${appealId}`)
    .then(({ data }) => data.data)

export const updateTeacherGradeAppeal = (
  appealId: string,
  payload: { status: 'IN_REVIEW' | 'REJECTED'; teacherReply?: string },
) => apiClient.patch<ApiResponse<TeacherGradeAppeal>>(`/teacher/grade-appeals/${appealId}`, payload)
  .then(({ data }) => data.data)

export const forceSubmitTeacherAttempt = (
  examId: string,
  scheduleId: string,
  attemptId: string,
  reason: string,
) => apiClient.post<ApiResponse<{ gradingPending: boolean }>>(
  `/teacher/exams/${examId}/schedules/${scheduleId}/submissions/${attemptId}/force-submit`, { reason },
).then(({ data }) => data.data)

export const gradeTeacherExamSubmission = (
  examId: string, scheduleId: string, attemptId: string, score: number, reason: string,
) => apiClient.patch(`/teacher/exams/${examId}/schedules/${scheduleId}/submissions/${attemptId}/grade`, {
  score, reason,
})

export const markTeacherSubmissionViolationsViewed = (
  examId: string,
  scheduleId: string,
  attemptId: string,
) => apiClient.post(`/teacher/exams/${examId}/schedules/${scheduleId}/submissions/${attemptId}/violations/viewed`)

export async function getProgrammingAdjustmentEvidence(examId: string, scheduleId: string, attemptId: string) {
  const { data } = await apiClient.get<{ data: import('../types/programming-evidence.types').ProgrammingEvidenceQuestion[] }>(`/teacher/exams/${examId}/schedules/${scheduleId}/submissions/${attemptId}/programming-evidence`)
  return data.data
}

export const finalizeTeacherSubmissionScore = (
  examId: string,
  scheduleId: string,
  attemptId: string,
  score: number,
  reason?: string,
  adjustmentType?: string,
  evidenceUrls?: string[],
  violationIds?: string[],
  programmingEvidence?: import('../types/programming-evidence.types').ProgrammingEvidenceSelection[],
) => apiClient.patch(`/teacher/exams/${examId}/schedules/${scheduleId}/submissions/${attemptId}/final-score`, { score, reason, adjustmentType, evidenceUrls, violationIds, programmingEvidence })

export const finalizeTeacherSubmissionScores = (
  examId: string,
  scheduleId: string,
  items: Array<{ attemptId: string; score: number; reason?: string; adjustmentType?: string; evidenceUrls?: string[]; violationIds?: string[]; programmingEvidence?: import('../types/programming-evidence.types').ProgrammingEvidenceSelection[] }>,
) => apiClient.patch(`/teacher/exams/${examId}/schedules/${scheduleId}/final-scores`, { items })

export const updateTeacherResultRelease = (
  examId: string,
  scheduleId: string,
  payload: { mode: 'IMMEDIATE' | 'MANUAL' | 'SCHEDULED'; releaseAt?: string | null; published: boolean },
) => apiClient.patch(`/teacher/exams/${examId}/schedules/${scheduleId}/results`, payload)
