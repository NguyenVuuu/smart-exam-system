import type { SaveAnswerBody } from '../validators/student-take-exam.validator'

export interface StartExamResult {
  attemptId: string
  startedAt: Date
  deadlineAt: Date
  remainingSeconds: number
}

// ─── API 2: Get Exam Content ──────────────────────────────────────────────────

export interface ExamContentResult {
  attemptId:        string
  title:            string
  durationMinutes:  number
  remainingSeconds: number
  deadlineAt:      Date
  integritySettings: ExamIntegritySettings
  questions: Array<ExamContentQuestion>
}

export interface ExamIntegritySettings {
  enableTabLock: boolean
  enableWebcam: boolean
  enableScreenMonitoring: boolean
  requireFullscreen: boolean
  blockCopyPaste: boolean
  blockRightClick: boolean
}

export type ExamContentQuestion =
  | ExamContentChoiceQuestion
  | ExamContentProgrammingQuestion

interface ExamContentQuestionBase {
  id:         string
  orderIndex: number
  content:    string
  points:     number
}

export interface ExamContentChoiceQuestion extends ExamContentQuestionBase {
  type:    'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
  options: Array<{ id: string; content: string }>
  answer:  string[]   // selectedOptionIds — empty array if not yet answered
}

export interface ExamContentProgrammingQuestion extends ExamContentQuestionBase {
  type:            'PROGRAMMING'
  draftSourceCode: string | null   // null if not yet answered
  language:        string
  programmingConfig: {
    timeLimitMs: number
    memoryLimitMb: number
    maxCodeSizeKb: number
  }
}

// ─── API 3: Save Answer ───────────────────────────────────────────────────────

export interface SaveAnswerInput {
  scheduleId: string
  attemptId:  string
  studentId:  string
  questionId: string
  answer:     SaveAnswerBody['answer']
}

export interface SaveAnswerResult {
  questionId:       string
  remainingSeconds: number
}

// ─── API 4: Submit Exam ───────────────────────────────────────────────────────

export interface SubmitExamResult {
  attemptId:   string
  submittedAt: Date
}

// ─── API 5: Get Attempt Status ────────────────────────────────────────────────

export interface AttemptStatusResult {
  attemptId:          string
  status:             string
  startedAt:          Date
  deadlineAt:         Date
  submittedAt:        Date | null
  endedBy:            string | null
  invalidationReason:  string | null
  forceSubmitReason:   string | null
  remainingSeconds:   number
  lastSavedAt:        Date | null
  isOnline:           boolean
  webcamStatus?:      string
  screenShareStatus?: string
  answeredCount:      number
  totalQuestionCount: number
}

export interface AttemptResult {
  available: boolean
  releaseMode: string
  releaseAt: Date | null
  score: number | null
  maxScore: number | null
  reviewPolicy: string | null
  reviewAvailable: boolean
  reviewAvailableAt: Date | null
  reviewConsumed: boolean
  reason: 'AVAILABLE' | 'GRADING' | 'PENDING_RELEASE' | 'NEVER'
  reviewItems: AttemptReviewItem[]
  scoreAdjustments: Array<{
    questions?: import('../services/score-adjustment-details').StudentAdjustedQuestion[]
    detailsAvailableAt?: Date | null
    id: string
    adjustmentType: string
    previousScore: number
    newScore: number
    reason: string
    evidenceUrls: string[]
    adjustedBy: string
    adjustedAt: Date
  }>
}

export interface AttemptReviewOption {
  id: string
  content: string
  isCorrect?: boolean
}

export interface AttemptReviewItem {
  questionId: string
  orderIndex: number
  type: string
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


// ─── API 6: Send Heartbeat ─────────────────────────────────────────────────────

export interface SendHeartbeatResult {
  remainingSeconds: number
  isOnline: boolean
}

export interface RecordViolationResult {
  id: string
  violationType: string
  severity: string
  detectedAt: Date
  endedAt?: Date | null
  durationSeconds?: number | null
  evidenceUrls: string[]
}

// ─── API 7: Run Code ───────────────────────────────────────────────────────────

export interface RunCodeResult {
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

type RunCodeTestCaseStatus =
  | 'PASSED'
  | 'WRONG_ANSWER'
  | 'RUNTIME_ERROR'
  | 'TIME_LIMIT_EXCEEDED'
  | 'MEMORY_LIMIT_EXCEEDED'
  | 'SYSTEM_ERROR'

interface RunCodeTestCaseBase {
  testCaseId: string
  isSample: boolean
  status: RunCodeTestCaseStatus
}

export interface RunCodeSampleTestCase extends RunCodeTestCaseBase {
  isSample: true
  input: string
  expectedOutput: string
  actualOutput: string | null
  executionTimeMs: number
  memoryUsedKb: number
}

export type RunCodeTestCase = RunCodeSampleTestCase
