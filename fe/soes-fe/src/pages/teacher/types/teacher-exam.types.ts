import type { Question } from './teacher-question-bank.types'
import type { TeacherExamCapabilities } from './teacher-exam-api.types'

export type ExamStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'LOCKED'
  | 'ARCHIVED'
export type ExamStudentVisibility = 'VISIBLE' | 'HIDDEN'
export type ExamType = 'MULTIPLE_CHOICE' | 'PROGRAMMING' | 'MIXED'
export type ExamCategory = 'QUIZ' | 'MIDTERM' | 'FINAL'
export type CreationMethod = 'MANUAL' | 'QUESTION_BANK' | 'AI_GENERATED' | 'MIXED'
export type ResultReleaseMode = 'IMMEDIATE' | 'MANUAL'
export type ExamSectionType = 'OBJECTIVE' | 'PROGRAMMING'
export type ExamIpMode = 'HOME' | 'CAMPUS'
export type ExamDistributionMode =
  | 'FIXED_ORDER'
  | 'SHUFFLE_QUESTIONS'
  | 'SHUFFLE_OPTIONS'
  | 'SHUFFLE_QUESTIONS_AND_OPTIONS'
  | 'RANDOM_SUBSET'

export interface ExamQuestionItem {
  questionId: string
  snapshotQuestionId?: string
  sourceQuestionId?: string | null
  questionEdited?: boolean
  question: Question
  points: number
  order: number
  sectionId?: string
}

export interface ExamSection {
  id: string
  title: string
  type: ExamSectionType
  description?: string
  targetPoints?: number
  order: number
}

export interface ExamSchedule {
  id: string
  examId: string
  courseOfferingId: string
  courseCode: string
  courseOfferings?: Array<{ id: string; code: string }>
  subjectName: string
  startTime: string
  endTime: string
  durationMinutes: number
  maxAttempts?: number
  participantCount?: number
  submissionCount?: number
  password?: string
  resultReleaseMode?: ResultReleaseMode
  resultReleaseAt?: string
  allowStudentReview?: boolean
  enableTabLock?: boolean
  requireFullscreen?: boolean
  enableWebcam?: boolean
  enableScreenMonitoring?: boolean
  blockCopyPaste?: boolean
  blockRightClick?: boolean
  ipMode?: ExamIpMode
  allowedIpRange?: string
  distributionMode?: ExamDistributionMode
  randomQuestionCount?: number | null
  resultsPublished?: boolean
  proctorIds?: string[]
  /** Danh sách sinh viên được phép vào ca — chỉ có giá trị với ca dự phòng */
  targetStudents?: Array<{ id: string; studentCode: string; fullName: string }>
  /** ID ca thi gốc nếu đây là ca dự phòng */
  makeupOfScheduleId?: string | null
  status: 'DRAFT' | 'SCHEDULED' | 'OPEN' | 'CLOSED' | 'CANCELLED'
}

export interface Exam {
  id: string
  authorId: string
  authorName: string
  subjectId: string
  subjectCode: string
  subjectName: string
  semesterId: string
  semesterCode: string
  semesterName: string
  title: string
  description: string
  category?: ExamCategory
  type: ExamType
  creationMethod: CreationMethod
  status: ExamStatus
  studentVisibility: ExamStudentVisibility
  defaultDurationMinutes: number
  sections?: ExamSection[]
  schedules?: ExamSchedule[]
  questions: ExamQuestionItem[]
  questionCount?: number
  scheduleCount?: number
  capabilities?: TeacherExamCapabilities
  totalPoints: number
  createdAt: string
  rejectionReason?: string
  revisionReason?: string
  revisionFeedback?: Array<{ questionId: string; order: number; title: string; note: string }>
  lockedReason?: string
  // Blockchain integrity
  contentHash?: string | null
  blockchainTxHash?: string | null
  blockchainAnchoredAt?: string | null
  etherscanUrl?: string | null
}

export interface StudentCodingSubmissionResult {
  questionId: string
  testCaseId: string
  passed: boolean
  input: string
  expectedOutput: string
  actualOutput: string
  executionTimeMs: number
  memoryKb: number
}

export interface GradeAdjustment {
  programmingEvidence?: import('./programming-evidence.types').ProgrammingEvidenceSnapshot | null
  id: string
  adjustmentType: 'SYSTEM_ERROR' | 'VIOLATION' | 'MANUAL_REVIEW' | 'GRADE_APPEAL' | 'OTHER'
  previousScore: number
  newScore: number
  reason: string
  evidenceUrls: string[]
  adjustedBy: string
  adjustedAt: string
}

export interface RegradeRequest {
  status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'
  reason: string
  submittedAt: string
  resolution?: string | null
  resolvedAt?: string | null
}

export interface ExamSubmission {
  aiRequirementReview?: { flagged: number; uncertain: number; pending: number; unviewed?: number }
  id: string
  examId: string
  scheduleId: string
  attemptId: string
  studentId: string
  studentCode: string
  studentName: string
  submittedAt: string
  hasSubmitted: boolean
  autoScore: number | null
  manualScoreOverride?: number | null
  overrideReason?: string
  violationCount: number
  violationsViewed: boolean
  violationsViewedAt?: string | null
  scoreAdjustments?: GradeAdjustment[]
  regradeRequest?: RegradeRequest
  finalScore: number | null
  /** true nếu attempt này thuộc ca thi dự phòng */
  isMakeup: boolean
  sectionScores?: Array<{ id: string; title: string; score: number; maxScore: number }>
  status: 'SUBMITTED' | 'AUTO_SUBMITTED' | 'GRADING' | 'GRADED' | 'PUBLISHED' | 'INVALIDATED'
  endedBy: 'STUDENT' | 'TIMEOUT' | 'SYSTEM' | 'PROCTOR' | null
  proctorActionReason: string | null
  codingResults?: StudentCodingSubmissionResult[]
  answers?: Array<{
    questionId: string
    selectedOptionIds?: string[]
    sourceCode?: string
    score?: number | null
    programmingLanguage?: 'JAVA' | 'C' | 'CPP' | 'PYTHON'
  }>
}

export interface ViolationRecord {
  id: string
  scheduleId: string
  attemptId: string
  studentId: string
  studentCode: string
  studentName: string
  type:
    | 'TAB_SWITCH'
    | 'FULLSCREEN_EXIT'
    | 'COPY_PASTE'
    | 'RIGHT_CLICK'
    | 'NO_FACE'
    | 'MULTIPLE_FACES'
    | 'LOOKING_AWAY'
    | 'PHONE_DETECTED'
    | 'CAMERA_BLOCKED'
    | 'CAMERA_DISCONNECTED'
    | 'CAMERA_PERMISSION_DENIED'
    | 'SCREEN_SHARE_STOPPED'
    | 'SCREEN_PERMISSION_DENIED'
    | 'PROCTOR_WEBCAM_CAPTURE'
    | 'PROCTOR_SCREEN_CAPTURE'
    | 'IP_CHANGED'
    | 'SHARED_IP'
    | 'HEARTBEAT_MISSED'
    | 'MULTIPLE_ACTIVE_SESSIONS'
    | 'INACTIVITY'
  timestamp: string
  endedAt?: string | null
  durationSeconds?: number | null
  severity: 'LOW' | 'MEDIUM' | 'HIGH'
  reviewStatus?: 'PENDING' | 'REVIEWED' | 'CONFIRMED' | 'DISMISSED' | 'WARNED' | 'FORCE_SUBMITTED' | 'INVALIDATED'
  reviewNote?: string | null
  reviewedAt?: string | null
  evidenceImageUrl?: string
  metadata?: { oldIp?: string; newIp?: string; ipAddress?: string; studentCount?: number; warningOnly?: boolean;
    confidence?: number; capturedAt?: string; boundingBox?: { originX: number; originY: number; width: number; height: number } } | null
  evidenceText?: string | null
  note?: string
}

export interface ProctoringSessionRecord {
  attemptId: string
  scheduleId: string
  studentId: string
  studentCode: string
  studentName: string
  attemptStatus: 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_SUBMITTED' | 'GRADING' | 'GRADED' | 'PUBLISHED' | 'INVALIDATED'
  endedBy?: 'STUDENT' | 'TIMEOUT' | 'SYSTEM' | 'PROCTOR' | null
  deadlineAt?: string
  isOnline: boolean
  ipAddress: string | null
  webcamStatus: 'NOT_REQUIRED' | 'PENDING_PERMISSION' | 'ACTIVE' | 'DISCONNECTED' | 'PERMISSION_DENIED' | 'BLOCKED'
  screenShareStatus: 'NOT_REQUIRED' | 'PENDING_PERMISSION' | 'ACTIVE' | 'STOPPED' | 'PERMISSION_DENIED'
  visionStatus?: 'READY' | 'RECOVERING' | 'UNAVAILABLE'
  lastHeartbeatAt: string | null
  lastWebcamHeartbeatAt: string | null
  lastScreenHeartbeatAt: string | null
  answeredCount: number
  totalQuestionCount: number
  violationCount: number
  ipWarningCount?: number
  lastViolation: {
    type: ViolationRecord['type']
    detectedAt: string
    endedAt: string | null
    durationSeconds: number | null
    description: string | null
  } | null
}

export interface CameraReportRecord {
  attemptId: string
  studentCode: string
  studentName: string
  cameraDisconnectedCount: number
  totalCameraDisconnectedSeconds: number
  noFaceCount: number
  multipleFacesCount: number
  cameraBlockedCount: number
  evidenceCount: number
  confirmedCount: number
  dismissedCount: number
  pendingCount: number
  riskSummary: 'NORMAL' | 'NEEDS_REVIEW' | 'SERIOUS'
}
