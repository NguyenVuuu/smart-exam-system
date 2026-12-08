export interface ScoreAdjustmentDto {
  programmingEvidence?: import('../services/programming-adjustment-evidence').ProgrammingEvidenceSnapshot | null
  id: string
  adjustmentType: 'SYSTEM_ERROR' | 'VIOLATION' | 'MANUAL_REVIEW' | 'GRADE_APPEAL' | 'OTHER'
  previousScore: number
  newScore: number
  reason: string
  evidenceUrls: string[]
  adjustedBy: string
  adjustedAt: Date
}

export interface ExamSubmissionDto {
  aiRequirementReview?: { flagged: number; uncertain: number; pending: number; unviewed: number }
  id: string
  examId: string
  scheduleId: string
  attemptId: string
  studentId: string
  studentCode: string
  studentName: string
  submittedAt: Date | null
  autoScore: number | null
  manualScoreOverride: number | null
  finalScore: number | null
  status: string
  endedBy: string | null
  proctorActionReason: string | null
  violationCount: number
  violationsViewed: boolean
  violationsViewedAt: Date | null
  /** true nếu attempt này thuộc ca thi dự phòng */
  isMakeup: boolean
  regradeRequest?: {
    status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'
    reason: string
    submittedAt: Date
    resolution: string | null
    resolvedAt: Date | null
  }
  scoreAdjustments: ScoreAdjustmentDto[]
  sectionScores: Array<{ id: string; title: string; score: number; maxScore: number }>
  answers: Array<{
    questionId: string
    selectedOptionIds: string[]
    sourceCode: string | null
    score: number | null
  }>
  codingResults: Array<{
    questionId: string
    testCaseId: string
    passed: boolean
    input: string
    expectedOutput: string
    actualOutput: string | null
    executionTimeMs: number
    memoryKb: number
  }>
}
