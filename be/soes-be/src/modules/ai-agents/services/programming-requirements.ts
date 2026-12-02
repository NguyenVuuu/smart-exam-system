import { programmingReviewAnswerSchema } from '../validators/ai-agent.validator'
import { decryptNullable } from '../../../lib/encryption'

export const loopLabels: Record<string, string> = {
  ANY: 'Sử dụng vòng lặp phù hợp (for, while hoặc do-while).',
  FOR_OR_WHILE: 'Sử dụng for hoặc while; chỉ cần một trong hai.',
  WHILE: 'Sử dụng while để thực hiện yêu cầu bài toán; không cấm vòng lặp hỗ trợ khác.',
  FOR: 'Sử dụng for để thực hiện yêu cầu bài toán; không cấm vòng lặp hỗ trợ khác.',
}

export function confirmedRequirements(question: { solutionRequirements?: string | null; loopRequirement?: string | null }) {
  const custom = (decryptNullable(question.solutionRequirements ?? null) ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 19)
  return [...(question.loopRequirement && loopLabels[question.loopRequirement] ? [loopLabels[question.loopRequirement]] : []), ...custom]
}

export function reviewProblemText(value: string) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&')
}

export function validateRequirementReview(raw: unknown, requirements: string[], sourceCode: string, problem?: { title: string; content: string }) {
  const review = programmingReviewAnswerSchema.parse(raw)
  const compact = (text: string) => text.replace(/\s+/g, '')
  const mappedIndices = new Map<number, number>(requirements.map((_, index) => [index, index]))
  const detected: typeof review.detectedRequirements = []
  review.detectedRequirements.forEach((item, index) => {
    const context = problem && (item.source === 'TITLE' ? problem.title : problem.content)
    const quote = compact(reviewProblemText(item.sourceQuote))
    if (!context || quote.length < 4 || !compact(reviewProblemText(context)).includes(quote) || requirements.length + detected.length >= 20) {
      review.requirementExtractionUncertain = true
      return
    }
    mappedIndices.set(requirements.length + index, requirements.length + detected.length)
    detected.push(item)
  })
  const assessments = review.requirementAssessments.filter(item => mappedIndices.has(item.requirementIndex))
    .map(item => ({ ...item, requirementIndex: mappedIndices.get(item.requirementIndex)! }))
  review.detectedRequirements = detected
  const allRequirements = [...requirements, ...detected.map(item => item.text)]
  review.requirementAssessments = allRequirements.map((_, index) => {
    const matches = assessments.filter(item => item.requirementIndex === index)
    const item = matches.length === 1 ? matches[0] : undefined
    const evidence = compact(item?.evidence ?? '')
    const ambiguous = index >= requirements.length && detected[index - requirements.length]?.ambiguous
    return !ambiguous && item && (item.status === 'UNCERTAIN' || evidence.length >= 8 && compact(sourceCode).includes(evidence)) ? item : {
      requirementIndex: index, status: 'UNCERTAIN' as const, evidence: null,
      reasoning: 'Chưa đủ bằng chứng từ mã nguồn; giảng viên cần kiểm tra yêu cầu này.',
    }
  })
  return review
}

export function requirementReviewStatus(review: ReturnType<typeof validateRequirementReview>) {
  if (review.requirementAssessments.some(item => item.status === 'NEEDS_REVIEW')) return 'FLAGGED'
  if (review.requirementExtractionUncertain || review.requirementAssessments.some(item => item.status === 'UNCERTAIN')) return 'UNCERTAIN'
  return review.requirementAssessments.length ? 'COMPLIANT' : 'DONE'
}
