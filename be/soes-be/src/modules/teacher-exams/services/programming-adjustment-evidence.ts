import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { decryptField, encryptField } from '../../../lib/encryption'
import { openExamOption } from '../../../lib/exam-option-secret'
import { ConflictError, ValidationError } from '../../../errors/AppError'

export type EvidencePart = 'REQUIREMENTS' | 'SOURCE_CODE' | 'TEST_CASES' | 'AI_REVIEW' | 'ANSWER_KEY'
export type EvidenceAnswerOption = { id: string; label: string; content: string; isConfiguredCorrect: boolean; isSelected: boolean }
export type EvidenceFeedback = { explanation: string; correctedOptionIds?: string[]; scoreAfter?: number }
export type ProgrammingEvidenceSelection = { submissionId: string; fingerprint: string; parts: EvidencePart[]; feedback?: EvidenceFeedback }
type EvidenceClient = Pick<Prisma.TransactionClient, 'programmingSubmission' | 'examAttemptQuestion' | 'studentAnswer'>

export async function programmingEvidenceCandidates(client: EvidenceClient, attemptId: string) {
  const rows = await client.programmingSubmission.findMany({
    where: { attemptId }, orderBy: { submissionNo: 'desc' },
    include: { examQuestion: true, testResults: { include: { testCase: true }, orderBy: { testCaseId: 'asc' } } },
  })
  const seen = new Set<string>()
  const programming = rows.filter(row => {
    if (seen.has(row.examQuestionId)) return false
    seen.add(row.examQuestionId)
    return true
  }).map(row => {
    const data = {
      submissionId: row.id, examQuestionId: row.examQuestionId, submissionNo: row.submissionNo,
      questionType: 'PROGRAMMING', answerOptions: undefined as EvidenceAnswerOption[] | undefined,
      submittedAt: row.submittedAt.toISOString(), language: row.language, status: row.status,
      questionTitle: decryptField(row.examQuestion.title), questionContent: decryptField(row.examQuestion.content),
      solutionRequirements: row.examQuestion.solutionRequirements ? decryptField(row.examQuestion.solutionRequirements) : null,
      loopRequirement: row.examQuestion.loopRequirement,
      sourceCode: row.sourceCode, passedTestCases: row.passedTestCases, totalTestCases: row.totalTestCases,
      aiReview: row.aiReview, aiReviewedAt: row.aiReviewedAt?.toISOString() ?? null,
      testCases: row.testResults.map(result => ({ id: result.testCaseId, isHidden: result.testCase.isHidden,
        input: decryptField(result.testCase.input), expectedOutput: decryptField(result.testCase.expectedOutput),
        actualOutput: result.actualOutput, status: result.status, errorMessage: result.errorMessage })),
    }
    return { ...data, fingerprint: createHash('sha256').update(JSON.stringify(data)).digest('hex') }
  })
  const [questions, answers] = await Promise.all([
    client.examAttemptQuestion.findMany({ where: { attemptId },
      orderBy: { displayOrder: 'asc' }, include: { attempt: { select: { submittedAt: true } },
        examQuestion: { include: { options: { orderBy: { orderIndex: 'asc' } } } } } }),
    client.studentAnswer.findMany({ where: { attemptId },
      select: { examQuestionId: true, selectedOptionIds: true, isCorrect: true, score: true } }),
  ])
  const objective = questions.filter(question => question.examQuestion.type !== 'PROGRAMMING').map(question => {
    const answer = answers.find(item => item.examQuestionId === question.examQuestionId)
    const options = question.examQuestion.options
    const order = [...new Set([...question.shuffledOptionIds, ...options.map(option => option.id)])]
    const ordered = order.flatMap(id => { const option = options.find(item => item.id === id); return option ? [option] : [] })
    const data = {
      submissionId: question.id, examQuestionId: question.examQuestionId, submissionNo: 0,
      questionType: question.examQuestion.type as string,
      submittedAt: question.attempt.submittedAt?.toISOString() ?? '', language: 'Trắc nghiệm',
      status: answer?.isCorrect === true ? 'PASSED' : answer?.isCorrect === false ? 'FAILED' : 'NOT_ANSWERED',
      questionTitle: decryptField(question.examQuestion.title), questionContent: decryptField(question.examQuestion.content),
      solutionRequirements: null, loopRequirement: null, sourceCode: '', passedTestCases: 0, totalTestCases: 0,
      aiReview: null, aiReviewedAt: null, testCases: [],
      answerOptions: ordered.map((option, index) => {
        const opened = openExamOption(option)
        return { id: option.id, label: index < 26 ? String.fromCharCode(65 + index) : String(index + 1),
          content: opened.content, isConfiguredCorrect: opened.isCorrect, isSelected: answer?.selectedOptionIds.includes(option.id) ?? false }
      }),
    }
    return { ...data, fingerprint: createHash('sha256').update(JSON.stringify(data)).digest('hex') }
  })
  return [...programming, ...objective].map(item => {
    const question = questions.find(question => question.examQuestionId === item.examQuestionId)
    const answer = answers.find(answer => answer.examQuestionId === item.examQuestionId)
    const row = rows.find(row => row.id === item.submissionId)
    const { fingerprint: _fingerprint, ...original } = item
    const data = { ...original, questionNumber: question?.displayOrder ?? null,
      maxScore: Number(question?.examQuestion.points ?? row?.examQuestion.points ?? 0),
      scoreBefore: Number(answer?.score ?? row?.score ?? 0) }
    return { ...data, fingerprint: createHash('sha256').update(JSON.stringify(data)).digest('hex') }
  })
}

export type ProgrammingEvidenceCandidate = Awaited<ReturnType<typeof programmingEvidenceCandidates>>[number]
export type ProgrammingEvidenceSnapshot = {
  version: 1; capturedAt: string; attemptId: string;
  questions: Array<Pick<ProgrammingEvidenceCandidate, 'submissionId' | 'examQuestionId' | 'submissionNo' | 'submittedAt' | 'language' | 'status' | 'questionTitle' | 'fingerprint'> & {
    parts: EvidencePart[]; questionContent?: string; solutionRequirements?: string | null; loopRequirement?: string | null;
    questionType?: string; answerOptions?: EvidenceAnswerOption[];
    questionNumber?: number | null; maxScore?: number; scoreBefore?: number; feedback?: EvidenceFeedback;
    sourceCode?: string; testCases?: ProgrammingEvidenceCandidate['testCases']; aiReview?: Prisma.JsonValue;
    aiReviewedAt?: string | null; passedTestCases?: number; totalTestCases?: number;
  }>
}

export async function captureProgrammingEvidence(client: EvidenceClient, attemptId: string, adjustmentType: string | undefined,
  selections: ProgrammingEvidenceSelection[] = []) {
  const relevant = ['MANUAL_REVIEW', 'SYSTEM_ERROR'].includes(adjustmentType ?? '')
  if (!relevant && !selections.length) return undefined
  const allCandidates = await programmingEvidenceCandidates(client, attemptId)
  const candidates = adjustmentType === 'MANUAL_REVIEW' ? allCandidates.filter(item => item.questionType === 'PROGRAMMING') : allCandidates
  if (relevant && candidates.length && !selections.length) throw new ValidationError('Vui lòng chọn bằng chứng phù hợp với loại điều chỉnh điểm.')
  if (!selections.length) return undefined
  if (new Set(selections.map(item => item.submissionId)).size !== selections.length) throw new ValidationError('Bằng chứng bị trùng bài nộp.')
  const questions = selections.map(selection => {
    const item = candidates.find(candidate => candidate.submissionId === selection.submissionId)
    if (!item || item.fingerprint !== selection.fingerprint) throw new ConflictError('Đề, bài nộp hoặc kết quả phân tích đã thay đổi. Vui lòng tải lại bằng chứng và chọn lại.')
    if (!selection.parts.length) throw new ValidationError('Cần chọn ít nhất một nội dung bằng chứng cho mỗi câu.')
    if (!selection.parts.some(part => part !== 'AI_REVIEW')) throw new ValidationError('Nhận xét AI cần đi kèm bằng chứng gốc từ đề, mã nguồn hoặc testcase.')
    if (selection.parts.includes('ANSWER_KEY') && !item.answerOptions) throw new ValidationError('Câu này không có đáp án trắc nghiệm để đối chiếu.')
    if (adjustmentType === 'SYSTEM_ERROR' && (!selection.parts.includes('REQUIREMENTS') ||
        !selection.parts.includes(item.questionType === 'PROGRAMMING' ? 'TEST_CASES' : 'ANSWER_KEY') ||
        selection.parts.some(part => ['SOURCE_CODE', 'AI_REVIEW'].includes(part)))) {
      throw new ValidationError('Lỗi cấu hình cần đính kèm đề và đáp án đã cấu hình hoặc testcase đã chấm.')
    }
    if (adjustmentType === 'MANUAL_REVIEW' && (!selection.parts.includes('REQUIREMENTS') || !selection.parts.includes('SOURCE_CODE') ||
        selection.parts.some(part => ['TEST_CASES', 'ANSWER_KEY'].includes(part)))) {
      throw new ValidationError('Chấm tay cần đính kèm yêu cầu đề và mã nguồn; đối chiếu lỗi cấu hình ở mục Hệ thống chấm sai.')
    }
    if (selection.parts.includes('AI_REVIEW') && !item.aiReview) throw new ValidationError('Câu này chưa có nhận xét AI để đính kèm.')
    if (selection.parts.includes('TEST_CASES') && !item.testCases.length) throw new ValidationError('Câu này chưa có kết quả testcase để đính kèm.')
    if (selection.feedback) {
      if (selection.feedback.explanation.trim().length < 5) throw new ValidationError('Nhận xét cho từng câu cần ít nhất 5 ký tự.')
      const score = selection.feedback.scoreAfter
      if (score !== undefined && (!Number.isFinite(score) || score < 0 || score > item.maxScore)) throw new ValidationError('Điểm chấm lại của câu phải nằm trong thang điểm câu hỏi.')
      const corrected = selection.feedback.correctedOptionIds
      if (adjustmentType === 'SYSTEM_ERROR' && item.answerOptions && !corrected?.length) throw new ValidationError('Vui lòng xác nhận đáp án đúng cho câu trắc nghiệm.')
      if (corrected && (!item.answerOptions || !corrected.length || corrected.some(id => !item.answerOptions?.some(option => option.id === id)) ||
        new Set(corrected).size !== corrected.length || item.questionType !== 'MULTIPLE_CHOICE' && corrected.length !== 1)) {
        throw new ValidationError('Đáp án đúng được xác nhận không hợp lệ cho câu hỏi này.')
      }
    }
    return {
      submissionId: item.submissionId, examQuestionId: item.examQuestionId, submissionNo: item.submissionNo,
      submittedAt: item.submittedAt, language: item.language, status: item.status, questionTitle: item.questionTitle,
      fingerprint: item.fingerprint, parts: selection.parts,
      questionType: item.questionType,
      questionNumber: item.questionNumber, maxScore: item.maxScore, scoreBefore: item.scoreBefore,
      ...(selection.feedback ? { feedback: selection.feedback } : {}),
      ...(selection.parts.includes('ANSWER_KEY') ? { answerOptions: item.answerOptions } : {}),
      ...(selection.parts.includes('REQUIREMENTS') ? { questionContent: item.questionContent, solutionRequirements: item.solutionRequirements, loopRequirement: item.loopRequirement } : {}),
      ...(selection.parts.includes('SOURCE_CODE') ? { sourceCode: item.sourceCode } : {}),
      ...(selection.parts.includes('TEST_CASES') ? { testCases: item.testCases, passedTestCases: item.passedTestCases, totalTestCases: item.totalTestCases } : {}),
      ...(selection.parts.includes('AI_REVIEW') ? { aiReview: item.aiReview, aiReviewedAt: item.aiReviewedAt } : {}),
    }
  })
  const snapshot: ProgrammingEvidenceSnapshot = { version: 1, capturedAt: new Date().toISOString(), attemptId, questions }
  return encryptField(JSON.stringify(snapshot))
}

export function readProgrammingEvidence(value: string | null): ProgrammingEvidenceSnapshot | null {
  if (!value) return null
  const snapshot = JSON.parse(decryptField(value)) as ProgrammingEvidenceSnapshot
  for (const question of snapshot.questions) {
    // Older evidence stored the decrypted envelope as option text and read the
    // public placeholder flag. Recover only a complete set of those envelopes.
    if (!question.answerOptions?.length || question.answerOptions.some(option => option.isConfiguredCorrect)) continue
    const decoded = question.answerOptions.map(option => {
      try {
        const data: unknown = JSON.parse(option.content)
        if (data && typeof data === 'object' && !Array.isArray(data) && 'format' in data && data.format === 'EXAM_OPTION_V1'
          && 'content' in data && typeof data.content === 'string' && 'isCorrect' in data && typeof data.isCorrect === 'boolean') {
          return { ...option, content: data.content, isConfiguredCorrect: data.isCorrect }
        }
      } catch { /* ordinary option text is preserved */ }
      return null
    })
    if (decoded.every(option => option !== null)) question.answerOptions = decoded
  }
  return snapshot
}
