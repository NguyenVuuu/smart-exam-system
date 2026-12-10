export type QuestionType =
  | 'SINGLE_CHOICE'
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'PROGRAMMING'
export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD'
export type AIDraftStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
export type QuestionBankScope = 'PERSONAL' | 'SHARED'

export interface QuestionOption {
  id: string
  content: string
  isCorrect: boolean
}

export interface TestCase {
  id: string
  input: string
  expectedOutput: string
  isHidden: boolean
}

export interface Question {
  solutionRequirements?: string | null
  loopRequirement?: string | null
  id: string
  subjectId: string
  subjectName: string
  topics?: Array<{ id: string; code: string; name: string }>
  teacherId: string
  teacherName: string
  bankScope?: QuestionBankScope
  reviewStatus?: 'PRIVATE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string
  removedByName?: string
  removedAt?: string
  removalReason?: string
  sharedBankItemId?: string
  type: QuestionType
  difficulty: DifficultyLevel
  aiDifficultyReason?: string
  title: string
  content: string
  explanation?: string
  options?: QuestionOption[]
  programmingLanguage?: 'JAVA' | 'C' | 'CPP' | 'PYTHON'
  timeLimitMs?: number
  memoryLimitMb?: number
  maxCodeSizeKb?: number
  testCases?: TestCase[]
  createdAt: string
  archivedAt?: string
}

export interface AIDraftQuestion extends Question {
  status: AIDraftStatus
  generationId?: string
  aiConfidence?: number
  sourceMaterialName: string
  sourceLocation?: string | null
}

export interface AIGenerationHistoryItem {
  id: string
  courseOfferingId: string
  courseCode: string
  teacherName: string
  generatedAt: string
  prompt: string
  aiModel: string
  materialsUsed: string[]
  questionCount: number
  approvedCount: number
  status: 'COMPLETED' | 'FAILED'
}
