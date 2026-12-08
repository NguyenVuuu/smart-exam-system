import { aiAgentConfig } from '../../../config'
import { AppError } from '../../../errors/AppError'
import { logger } from '../../../lib/logger'
import { currentRequestId } from '../../../lib/performance'
import { getStoredAiSettings } from '../../admin-system-settings/services/ai-settings-reader'
import { z } from 'zod'
import { agentAnswerSchema, examDraftProposalSchema, practiceDraftSchema, programmingPracticeDraftSchema, programmingReviewAnswerSchema, topicSuggestionSchema } from '../validators/ai-agent.validator'

type AgentPath = '/v1/student/insights' | '/v1/student/practice-draft' | '/v1/student/programming-practice-draft' | '/v1/teacher/insights' | '/v1/teacher/exam-draft' | '/v1/teacher/topic-suggestion' | '/v1/teacher/question-draft' | '/v1/teacher/programming-review'

async function requestAgent<T extends z.ZodType>(path: AgentPath, payload: unknown, schema: T, timeoutMs = aiAgentConfig.timeoutMs): Promise<z.infer<T>> {
  if (!aiAgentConfig.enabled || !aiAgentConfig.sharedSecret) {
    throw new AppError(503, 'AI assistant is not configured')
  }
  const body = z.record(z.string(), z.unknown()).parse(payload)
  const model = typeof body.model === 'string' ? body.model : (await getStoredAiSettings()).model
  const startedAt = Date.now()
  const requestId = currentRequestId()
  try {
    const response = await fetch(new URL(path, aiAgentConfig.baseUrl), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${aiAgentConfig.sharedSecret}`,
        'content-type': 'application/json',
        ...(requestId ? { 'x-request-id': requestId } : {}),
      },
      body: JSON.stringify({ ...body, model }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      logger.warn('AI agent returned an error', { requestId, workflow: path, status: response.status, elapsedMs: Date.now() - startedAt })
      if (response.status === 429) throw new AppError(429, 'AI provider rate limit reached')
      if (response.status === 503) throw new AppError(503, 'AI provider is temporarily unavailable')
      if (response.status === 422 && path === '/v1/teacher/insights') {
        throw new AppError(422, 'Dữ liệu phân tích lớp chưa hợp lệ để trợ lý xử lý. Vui lòng tải lại trang và thử lại.')
      }
      if (response.status === 422 && path === '/v1/teacher/exam-draft') {
        throw new AppError(422, 'Trợ lý chưa chọn được đủ câu hỏi phù hợp. Hãy giảm số câu hoặc điều chỉnh yêu cầu và thử lại.')
      }
      if (response.status === 422 && path === '/v1/student/programming-practice-draft') {
        const error = await response.json().catch(() => null) as { detail?: unknown } | null
        const detail = typeof error?.detail === 'string' ? error.detail : ''
        if (detail === 'Material has no usable evidence' || detail === 'Material has no readable text' ||
          detail === 'Material cannot be read') {
          throw new AppError(422, 'Chưa tìm được nội dung phù hợp trong tài liệu hoặc nguồn web để tạo bài lập trình')
        }
        if (detail === 'Programming practice question count mismatch' ||
          detail === 'Duplicate programming practice question') {
          throw new AppError(422, 'AI chưa tạo đủ bài lập trình khác nhau. Hãy giảm số câu hoặc nêu chủ đề cụ thể hơn')
        }
        throw new AppError(422, 'AI chưa tạo được bài lập trình phù hợp với tài liệu và yêu cầu. Vui lòng thử lại')
      }
      if (response.status === 422 && path === '/v1/student/practice-draft') {
        const error = await response.json().catch(() => null) as { detail?: unknown } | null
        const detail = typeof error?.detail === 'string' ? error.detail : ''
        if (detail === 'Material has no readable text' || detail === 'Material cannot be read') {
          throw new AppError(422, 'AI study material has no readable text')
        }
        if (detail === 'Practice question count mismatch') {
          throw new AppError(422, 'AI generated fewer questions than requested')
        }
        if (detail === 'Practice question asks about document structure') {
          throw new AppError(422, 'AI generated questions about document structure instead of subject knowledge')
        }
        if (detail === 'Practice question lacks a source quote' ||
          detail === 'Practice answer is not uniquely supported by its source quote') {
          throw new AppError(422, 'AI could not verify the answers against the selected material')
        }
        throw new AppError(422, 'AI could not create enough verified practice questions')
      }
      if (response.status === 422 && path === '/v1/teacher/question-draft') {
        throw new AppError(422, 'Tài liệu hoặc phạm vi chủ đề đã chọn chưa đủ nội dung để tạo đủ số câu hỏi đạt yêu cầu. Vui lòng giảm số câu, mở rộng chủ đề hoặc chọn thêm tài liệu.')
      }
      throw new AppError(503, 'AI assistant is temporarily unavailable')
    }
    const answer = schema.parse(await response.json())
    logger.info('AI agent request completed', { requestId, workflow: path, model, elapsedMs: Date.now() - startedAt })
    return answer
  } catch (error) {
    if (error instanceof AppError) throw error
    logger.warn('AI agent request failed', { requestId, workflow: path, elapsedMs: Date.now() - startedAt,
      cause: error instanceof Error ? error.name : 'Unknown' })
    throw new AppError(503, 'AI assistant is temporarily unavailable')
  }
}

export const requestInsightAgent = (path: '/v1/student/insights' | '/v1/teacher/insights', payload: unknown) =>
  requestAgent(path, payload, agentAnswerSchema)

export const requestExamDraftAgent = (payload: unknown) =>
  requestAgent('/v1/teacher/exam-draft', payload, examDraftProposalSchema, 65000)

export const requestTopicSuggestionAgent = (payload: unknown) =>
  requestAgent('/v1/teacher/topic-suggestion', payload, topicSuggestionSchema)

export const requestPracticeDraftAgent = (payload: unknown) =>
  requestAgent('/v1/student/practice-draft', payload, practiceDraftSchema, 130000)

export const requestProgrammingPracticeDraftAgent = (payload: unknown) =>
  requestAgent('/v1/student/programming-practice-draft', payload, programmingPracticeDraftSchema, 180000)

export const requestQuestionDraftAgent = (payload: unknown, timeoutMs: number) =>
  requestAgent('/v1/teacher/question-draft', payload, z.record(z.string(), z.unknown()), timeoutMs)

export const requestProgrammingReviewAgent = (payload: unknown) =>
  requestAgent('/v1/teacher/programming-review', payload, programmingReviewAnswerSchema, Math.max(aiAgentConfig.timeoutMs, 120_000))
