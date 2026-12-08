import { apiClient } from '../../../api/axios'
import type { AgentConversationSummary, AgentConversationTurn } from '../../../components/common/AgentConversationHistory'

export interface TeacherLearningInsights {
  analyzedAttemptCount: number
  limitedToRecentAttempts: boolean
  topics: Array<{
    topicId: string
    name: string
    questionCount: number
    distinctQuestionCount: number
    respondentCount: number
    percentage: number
    sufficientData: boolean
  }>
  questions: Array<{
    questionId: string
    title: string
    exposureCount: number
    respondentCount: number
    averagePercentage: number
    signal: 'INSUFFICIENT_DATA' | 'VERY_HARD' | 'VERY_EASY' | 'NORMAL'
  }>
  classes: Array<{
    courseOfferingId: string
    code: string
    studentCount: number
    sufficientData: boolean
    topics: TeacherLearningInsights['topics']
  }>
}

export interface TeacherLearningAnswer {
  summary: string
  actions: string[]
  caveat: string | null
}

export interface ProgrammingReview {
  detectedRequirements?: Array<{ text: string; source: 'TITLE' | 'DESCRIPTION'; sourceQuote: string; ambiguous: boolean }>
  requirementExtractionUncertain?: boolean
  requirementAssessments?: Array<{ requirementIndex: number; status: 'COMPLIANT' | 'NEEDS_REVIEW' | 'UNCERTAIN'; reasoning: string; evidence?: string | null }>
  summary: string
  approach?: string | null
  approachEvidence?: string | null
  timeComplexity?: string | null
  timeComplexityEvidence?: string | null
  spaceComplexity?: string | null
  spaceComplexityEvidence?: string | null
  complexityReasoning?: string | null
  suggestions: string[]
  caveat: string
}

interface ApiResponse<T> { data: T }

export interface SavedProgrammingReview {
  status: string; requirements: string[]; review: ProgrammingReview | null
  reviewedAt: string | null; decision: 'CONFIRMED' | 'DISMISSED' | null; note: string | null
  viewedAt: string | null
}
export async function markProgrammingReviewViewed(attemptId: string, examQuestionId: string, reviewedAt: string) {
  const { data } = await apiClient.post<ApiResponse<SavedProgrammingReview>>('/teacher/learning/programming-review/viewed', { attemptId, examQuestionId, reviewedAt })
  return data.data
}
export async function getProgrammingReview(attemptId: string, examQuestionId: string) {
  const { data } = await apiClient.get<ApiResponse<SavedProgrammingReview>>('/teacher/learning/programming-review', { params: { attemptId, examQuestionId } })
  return data.data
}
export async function decideProgrammingReview(attemptId: string, examQuestionId: string, decision: 'CONFIRMED' | 'DISMISSED', note: string) {
  const { data } = await apiClient.post<ApiResponse<SavedProgrammingReview>>('/teacher/learning/programming-review/decision', { attemptId, examQuestionId, decision, note })
  return data.data
}

export async function getTeacherLearningInsights(scheduleId: string): Promise<TeacherLearningInsights> {
  const { data } = await apiClient.get<ApiResponse<TeacherLearningInsights>>(`/teacher/learning/schedules/${scheduleId}/insights`)
  return data.data
}

export async function askTeacherLearningAgent(scheduleId: string, message: string, conversationId?: string) {
  const { data } = await apiClient.post<ApiResponse<{ answer: TeacherLearningAnswer; conversationId: string }>>(
    `/teacher/learning/schedules/${scheduleId}/ask`, { message, conversationId },
  )
  return data.data
}

export async function listTeacherLearningConversations(scheduleId: string): Promise<AgentConversationSummary[]> {
  const { data } = await apiClient.get<ApiResponse<AgentConversationSummary[]>>(
    `/teacher/learning/schedules/${scheduleId}/conversations`)
  return data.data
}

export async function getTeacherLearningConversation(scheduleId: string, id: string): Promise<{ id: string; turns: AgentConversationTurn<TeacherLearningAnswer>[] }> {
  const { data } = await apiClient.get<ApiResponse<{ id: string; turns: AgentConversationTurn<TeacherLearningAnswer>[] }>>(
    `/teacher/learning/schedules/${scheduleId}/conversations/${id}`)
  return data.data
}

export async function reviewProgrammingSubmission(attemptId: string, examQuestionId: string): Promise<ProgrammingReview> {
  const { data } = await apiClient.post<ApiResponse<ProgrammingReview>>(
    '/teacher/learning/programming-review', { attemptId, examQuestionId }, { timeout: 130000 },
  )
  return data.data
}
