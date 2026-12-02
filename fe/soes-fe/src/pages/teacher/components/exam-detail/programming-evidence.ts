import { useAccountQuery } from '../../../../hooks/useAccountQuery'
import { getProgrammingAdjustmentEvidence } from '../../api/teacher-exams.api'
import type { ProgrammingEvidenceQuestion, ProgrammingEvidenceSelection } from '../../types/programming-evidence.types'
import type { AdjustmentType } from './score-adjustment-options'

export function selectedEvidence(question: ProgrammingEvidenceQuestion, selection: ProgrammingEvidenceSelection): ProgrammingEvidenceQuestion {
  const { questionContent, solutionRequirements, loopRequirement, sourceCode, testCases, aiReview, aiReviewedAt, answerOptions, ...metadata } = question
  return { ...metadata, parts: selection.parts,
    ...(selection.parts.includes('REQUIREMENTS') ? { questionContent, solutionRequirements, loopRequirement } : {}),
    ...(selection.parts.includes('SOURCE_CODE') ? { sourceCode } : {}),
    ...(selection.parts.includes('TEST_CASES') ? { testCases } : {}),
    ...(selection.parts.includes('AI_REVIEW') ? { aiReview, aiReviewedAt } : {}),
    ...(selection.parts.includes('ANSWER_KEY') ? { answerOptions } : {}),
  }
}

export function useProgrammingEvidence(examId: string, scheduleId: string, attemptId: string) {
  return useAccountQuery(['programming-adjustment-evidence', examId, scheduleId, attemptId],
    () => getProgrammingAdjustmentEvidence(examId, scheduleId, attemptId), Boolean(examId && scheduleId && attemptId))
}

export function evidenceReady(query: ReturnType<typeof useProgrammingEvidence>, type: AdjustmentType, selections: ProgrammingEvidenceSelection[]) {
  if (!['MANUAL_REVIEW', 'SYSTEM_ERROR'].includes(type)) return true
  if (query.isError || !query.data) return false
  const relevant = type === 'MANUAL_REVIEW' ? query.data.filter(question => !question.questionType || question.questionType === 'PROGRAMMING') : query.data
  return !relevant.length || selections.length > 0 && selections.every(item => {
    const question = relevant.find(question => question.submissionId === item.submissionId && question.fingerprint === item.fingerprint)
    if (!question || !item.parts.includes('REQUIREMENTS')) return false
    if (item.feedback) {
      if (item.feedback.explanation.trim().length < 5) return false
      if (type === 'SYSTEM_ERROR' && question.answerOptions && !item.feedback.correctedOptionIds?.length) return false
    }
    if (type === 'MANUAL_REVIEW') return item.parts.includes('SOURCE_CODE') && !item.parts.some(part => ['TEST_CASES', 'ANSWER_KEY'].includes(part))
    const programming = !question.questionType || question.questionType === 'PROGRAMMING'
    return item.parts.includes(programming ? 'TEST_CASES' : 'ANSWER_KEY') && !item.parts.some(part => ['SOURCE_CODE', 'AI_REVIEW'].includes(part))
  })
}
