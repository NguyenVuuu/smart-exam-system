import { requireGemini } from '../../../lib/gemini'
import { requestQuestionDraftAgent } from '../../ai-agents/services/ai-agent.client'
import { logger } from '../../../lib/logger'
import { ValidationError } from '../../../errors/AppError'
import type { GeneratedQuestion } from '../schemas/generated-question.schema'
import { buildGenerationResponseSchema, type GenerationRequirements } from '../schemas/generation-requirements'
import { buildGenerationSystemInstruction } from '../prompts/question-generation.prompt'
import { detectQuestionLanguage } from '../prompts/question-language'
import { buildCorrectionPrompt } from '../prompts/question-correction.prompt'
import type { AiInputContent } from './document-reader.service'
import { mergeCorrections, reviewError, reviewGeneratedResponse, type GenerationReview } from './generated-response.review'
import type { ReportGenerationProgress } from './generation-progress'
import { describeValidationError, geminiErrorDiagnostics, toGeminiError } from './gemini-generation.errors'
import { generationThinkingConfig, generationTokenLimit } from './gemini-generation.config'
import { calibrateTeacherProgrammingQuestions } from './teacher-programming-calibration'

interface GeminiGenerationRequest extends GenerationRequirements {
  contents: AiInputContent[]
  prompt: string
  userPrompt?: string
  model: string
  timeoutMs: number
  onProgress?: ReportGenerationProgress
}

export const generateWithGemini = (request: GeminiGenerationRequest) => generateReviewedQuestions(request, false)
export const generateWithQuestionAgent = (request: GeminiGenerationRequest) => generateReviewedQuestions(request, true)

async function generateReviewedQuestions(request: GeminiGenerationRequest, useAgent: boolean) {
  const startedAt = Date.now()
  const deadline = startedAt + request.timeoutMs
  const signal = AbortSignal.timeout(request.timeoutMs)
  const lang = detectQuestionLanguage(request.userPrompt, request.extraction)
  const systemInstruction = buildGenerationSystemInstruction(lang)
  const parts = request.contents.map(content => content.type === 'text'
    ? { text: content.text }
    : { inlineData: { data: content.data, mimeType: content.mime_type } })
  let currentRequest: GenerationRequirements = request
  let previousReview: GenerationReview | undefined
  let validationReason = ''

  const MAX_ATTEMPTS = 3
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const remainingMs = deadline - Date.now()
      if (remainingMs <= 0 || signal.aborted) throw new DOMException('AI generation timeout', 'TimeoutError')
      const attemptStartedAt = Date.now()
      request.onProgress?.({ stage: attempt === 0 ? 'GENERATING' : 'CORRECTING',
        completedCount: previousReview?.slots.filter(Boolean).length ?? 0,
        requestedCount: request.extraction ? previousReview?.slots.length : request.questionCount })
      const response = useAgent ? {
        text: JSON.stringify(await requestQuestionDraftAgent({
          model: request.model,
          systemInstruction,
          prompt: attempt === 0 ? request.prompt : buildCorrectionPrompt(request.prompt, previousReview, validationReason),
          contents: request.contents,
          responseSchema: buildGenerationResponseSchema(currentRequest, lang),
          timeoutSeconds: Math.min(180, Math.max(10, Math.ceil(remainingMs / 1000))),
          maxOutputTokens: generationTokenLimit(currentRequest),
          extraction: request.extraction,
        }, remainingMs)),
        candidates: undefined,
        usageMetadata: undefined,
      } : await requireGemini().models.generateContent({
        model: request.model,
        contents: [...parts, { text: attempt === 0 ? request.prompt
          : buildCorrectionPrompt(request.prompt, previousReview, validationReason) }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseJsonSchema: buildGenerationResponseSchema(currentRequest, lang),
          maxOutputTokens: generationTokenLimit(currentRequest),
          thinkingConfig: generationThinkingConfig(request.model),
          abortSignal: signal,
          httpOptions: { timeout: remainingMs, retryOptions: { attempts: 1 } },
        },
      })
      if (signal.aborted || Date.now() >= deadline) throw new DOMException('AI generation timeout', 'TimeoutError')
      logger.info('AI generation response received', {
        model: request.model, attempt: attempt + 1, elapsedMs: Date.now() - startedAt,
        attemptElapsedMs: Date.now() - attemptStartedAt,
        requestedCount: currentRequest.questionCount, difficulty: request.difficulty,
        finishReason: response.candidates?.[0]?.finishReason,
        outputTokens: response.usageMetadata?.candidatesTokenCount,
        inputTokens: response.usageMetadata?.promptTokenCount,
      })
      // An incomplete response cannot be repaired by repeating the same token-limited request.
      if (response.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
        throw new ValidationError('AI đã đạt giới hạn đầu ra. Vui lòng giảm số câu mỗi lần sinh.')
      }
      try {
        request.onProgress?.({ stage: 'VALIDATING' })
        const review = reviewGeneratedResponse(response.text, currentRequest)
        if (review.issues.length) {
          logger.warn('AI generation requires correction', {
            model: request.model, attempt: attempt + 1, elapsedMs: Date.now() - startedAt,
            acceptedCount: review.slots.filter(Boolean).length,
            correctionCount: review.slots.filter(item => item === null).length,
            issues: review.issues.slice(0, 20).map(({ path, code }) => ({ path, code })),
          })
          // Merge any newly accepted valid questions into previousReview slots
          const newlyValid = review.slots.filter((item): item is GeneratedQuestion => item !== null)
          if (previousReview) {
            let fillIdx = 0
            const mergedSlots = previousReview.slots.map(slot => slot ?? newlyValid[fillIdx++] ?? null)
            previousReview = { slots: mergedSlots, issues: review.issues, rejected: review.rejected }
          } else {
            previousReview = review
          }
          const missingCount = previousReview.slots.filter(item => item === null).length
          if (missingCount === 0) {
            const complete = previousReview.slots.filter((item): item is GeneratedQuestion => item !== null)
            logger.info('AI generation validated', { count: complete.length, attempts: attempt + 1, elapsedMs: Date.now() - startedAt })
            return await calibrateTeacherProgrammingQuestions(complete)
          }
          if (attempt < MAX_ATTEMPTS - 1) {
            currentRequest = { ...request, questionCount: missingCount }
            continue
          }
          const partialValid = previousReview.slots.filter((item): item is GeneratedQuestion => item !== null)
          if (partialValid.length > 0) {
            logger.warn('AI generation returning partial valid questions after retries', {
              acceptedCount: partialValid.length, requestedCount: request.questionCount,
            })
            return await calibrateTeacherProgrammingQuestions(partialValid)
          }
          throw new ValidationError(reviewError(review))
        }
        const replacements = review.slots.filter((item): item is GeneratedQuestion => item !== null)
        const questions = previousReview ? mergeCorrections(previousReview, replacements) : replacements
        const finalReview = reviewGeneratedResponse(JSON.stringify({ questions }), request)
        if (finalReview.issues.length) {
          const validOnly = finalReview.slots.filter((item): item is GeneratedQuestion => item !== null)
          if (attempt < MAX_ATTEMPTS - 1) {
            previousReview = finalReview
            currentRequest = { ...request, questionCount: finalReview.slots.filter(item => item === null).length }
            continue
          }
          if (validOnly.length > 0) {
            return await calibrateTeacherProgrammingQuestions(validOnly)
          }
          throw new ValidationError(reviewError(finalReview))
        }
        logger.info('AI generation validated', { count: questions.length, attempts: attempt + 1, elapsedMs: Date.now() - startedAt })
        return await calibrateTeacherProgrammingQuestions(questions)
      } catch (error) {
        const reason = describeValidationError(error)
        if (attempt >= MAX_ATTEMPTS - 1 || !reason) {
          const fallbackValid = previousReview?.slots.filter((item): item is GeneratedQuestion => item !== null) ?? []
          if (fallbackValid.length > 0) {
            logger.warn('AI generation returning accumulated valid questions after retry error', {
              acceptedCount: fallbackValid.length, requestedCount: request.questionCount,
            })
            return await calibrateTeacherProgrammingQuestions(fallbackValid)
          }
          throw error
        }
        validationReason = reason
        if (!previousReview) currentRequest = request
        logger.warn('AI generation requires correction', {
          model: request.model, attempt: attempt + 1, elapsedMs: Date.now() - startedAt,
          errorType: error instanceof SyntaxError ? 'JSON' : 'REQUIREMENTS',
        })
      }
    }
    throw new ValidationError('AI chưa tạo được câu hỏi đúng yêu cầu sau khi thử lại.')
  } catch (error) {
    logger.error('AI generation request failed', {
      ...geminiErrorDiagnostics(error), model: request.model,
      elapsedMs: Date.now() - startedAt, requestedCount: request.questionCount,
    })
    if (useAgent) throw error
    throw toGeminiError(error, request.model)
  }
}
