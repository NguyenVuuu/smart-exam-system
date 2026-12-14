import { AppError, ValidationError } from '../../../errors/AppError'
import { judge0Service } from '../../../lib/judge0'
import { logger } from '../../../lib/logger'
import { programmingPracticeQuestionSchema } from '../validators/ai-agent.validator'
import type { z } from 'zod'
import { verifyReferenceOnce } from './reference-verification.cache'

export type ProgrammingQuestion = z.infer<typeof programmingPracticeQuestionSchema>

const MAX_GENERATION_ATTEMPTS = 3
const REFERENCE_CHECK_BATCH_SIZE = 5
const PRACTICE_GRADING_WORKERS = 6

function normalizedStem(stem: string) {
  return stem.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN')
}

const EMBEDDED_IO_EXAMPLE_RE =
  /(?:\r?\n)+\s*(?:\*{0,2}(?:ví\s*dụ(?:\s*minh\s*họa)?|example)\s*:?\*{0,2}\s*(?:\r?\n)+\s*)?\*{0,2}(?:sample\s+input|ví\s*dụ\s*đầu\s*vào|input|đầu\s*vào\s*mẫu)\s*:\*{0,2}[\s\S]*?\*{0,2}(?:sample\s+output|ví\s*dụ\s*đầu\s*ra|output|đầu\s*ra\s*mẫu)\s*:\*{0,2}[\s\S]*$/i

export function stripEmbeddedIoExample(stem: string): string {
  const cleaned = stem.replace(EMBEDDED_IO_EXAMPLE_RE, '').trimEnd()
  const base = cleaned.length >= 40 ? cleaned : stem.trim()
  return base
    .replace(/^(#{1,4}\s*)Định\s+dạng[^\r\n]*?(?:\(\s*Input\s*\)|\bInput\b)\s*:?\s*$/gim, '$1Định dạng đầu vào (Input)')
    .replace(/^(#{1,4}\s*)Định\s+dạng[^\r\n]*?(?:\(\s*Output\s*\)|\bOutput\b)\s*:?\s*$/gim, '$1Định dạng đầu ra (Output)')
}

export function normalizePracticeIoText(text: string): string {
  return text
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\r\n/g, '\n')
    .trimEnd()
}

const MALFORMED_USING_RE = /^(\s*)#\s*(using\b.*)$/gm
const MALFORMED_INCLUDE_RE =
  /^(\s*)#(?!include\b|define\b|ifdef\b|ifndef\b|if\b|elif\b|else\b|endif\b|pragma\b|undef\b|using\b)([a-zA-Z0-9_./+]+)>?\s*$/gm

export function normalizePracticeCodeText(code: string, language?: ProgrammingQuestion['language']): string {
  let cleaned = code.replace(/\r\n/g, '\n')
  if (!cleaned.includes('\n') && cleaned.includes('\\n')) {
    cleaned = cleaned
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
  }
  if (language === 'C' || language === 'CPP') {
    cleaned = cleaned
      .replace(MALFORMED_USING_RE, '$1$2')
      .replace(MALFORMED_INCLUDE_RE, '$1#include <$2>')
  }
  return cleaned
}

export async function collectVerifiedProgrammingQuestions(desiredCount: number,
  generate: (missing: number, excludedStems: string[]) => Promise<ProgrammingQuestion[]>,
  verify: (questions: ProgrammingQuestion[]) => Promise<ProgrammingQuestion[]>) {
  const accepted: ProgrammingQuestion[] = []
  const attemptedStems: string[] = []
  const attemptedKeys = new Set<string>()

  for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS && accepted.length < desiredCount; attempt += 1) {
    const missing = desiredCount - accepted.length
    const generationStarted = Date.now()
    const generated = await generate(missing, attemptedStems.slice(-20).map((stem) => stem.slice(0, 300)))
    const generationMs = Date.now() - generationStarted
    const novel = generated.filter((question) => {
      const key = normalizedStem(question.stem)
      if (attemptedKeys.has(key)) return false
      attemptedKeys.add(key)
      attemptedStems.push(question.stem)
      return true
    })
    const verificationStarted = Date.now()
    const verified = await verify(novel)
    const judgeMs = Date.now() - verificationStarted
    accepted.push(...verified.slice(0, missing))
    logger.info('AI programming practice Judge verification completed', {
      attempt, requested: missing, generated: generated.length, novel: novel.length,
      accepted: verified.length, remaining: desiredCount - accepted.length, generationMs, judgeMs,
      referenceCheck: 'FIRST_TEST_CASE',
    })

  }

  if (accepted.length < desiredCount) {
    throw new ValidationError(`AI chưa tạo đủ bài lập trình vượt qua kiểm thử (${accepted.length}/${desiredCount}). Vui lòng thử lại`)
  }
  return accepted
}

export function wantsProgrammingPractice(instruction?: string): boolean {
  const text = (instruction ?? '').toLocaleLowerCase('vi-VN')
  if (/dự đoán|trắc nghiệm|chọn đáp án|đọc hiểu|tìm lỗi/.test(text)) return false
  return /viết\s+(?:mã|code|chương trình|hàm)|lập trình\s+(?:bài|chương trình|giải thuật)|bài\s+(?:tập\s+)?lập trình|chạy\s+judge/.test(text)
}

export function practiceLanguage(instruction: string | undefined, subjectName: string): 'C' | 'CPP' | 'JAVA' | 'PYTHON' {
  const detect = (text: string) => {
    if (/\bPython\b/i.test(text)) return 'PYTHON'
    if (/(?:\bC\+\+|\bCPP\b)/i.test(text)) return 'CPP'
    if (/\bJava\b/i.test(text)) return 'JAVA'
    if (/\bC\b/.test(text)) return 'C'
    return null
  }
  const language = detect(instruction ?? '') ?? detect(subjectName)
  if (language) return language
  throw new ValidationError('Bài viết mã chỉ hỗ trợ tài liệu môn C, C++, Java hoặc Python')
}

async function runCase(sourceCode: string, language: ProgrammingQuestion['language'],
  test: ProgrammingQuestion['testCases'][number]) {
  try {
    const normalizedCode = normalizePracticeCodeText(sourceCode, language)
    const normalizedInput = normalizePracticeIoText(test.input)
    const normalizedExpected = normalizePracticeIoText(test.expectedOutput).trim()
    const result = await judge0Service.submitAndPoll({
      source_code: normalizedCode, language_id: language, stdin: normalizedInput,
      expected_output: normalizedExpected, cpu_time_limit: 2, memory_limit: 128000,
    })
    if (result.status.id === 13) throw new AppError(503, 'Judge tạm thời không khả dụng')
    const actualOutput = (result.stdout ?? '').trim().replace(/\r\n/g, '\n')
    const expectedOutput = normalizedExpected
    const executedOk = result.status.id === 3 || result.status.id === 4
    const passed = executedOk && actualOutput === expectedOutput
    const outcome = passed ? 'PASSED' : result.status.id === 6 ? 'COMPILE_ERROR'
      : result.status.id >= 7 && result.status.id <= 12 ? 'RUNTIME_ERROR'
        : result.status.id === 5 ? 'TIME_LIMIT_EXCEEDED' : 'OUTPUT_MISMATCH'
    const compileOutput = (result.compile_output ?? result.stderr ?? '').trim().slice(0, 200) || undefined
    return { passed, executedOk, actualOutput, compileOutput, outcome, judgeStatusId: result.status.id, judgeStatus: result.status.description, isUnavailable: false }
  } catch (error) {
    logger.warn('Judge0 submission error during practice verification', { error: error instanceof Error ? error.message : String(error) })
    return { passed: false, executedOk: false, actualOutput: '', compileOutput: undefined, outcome: 'ERROR', judgeStatusId: null, judgeStatus: 'Judge unavailable', isUnavailable: true }
  }
}

export async function runProgrammingPracticeSample(sourceCode: string, question: ProgrammingQuestion) {
  const sample = question.testCases[0]
  try {
    const normalizedInput = normalizePracticeIoText(sample.input)
    const normalizedExpected = normalizePracticeIoText(sample.expectedOutput).trim()
    const result = await judge0Service.submitAndPoll({
      source_code: sourceCode, language_id: question.language, stdin: normalizedInput,
      expected_output: normalizedExpected, cpu_time_limit: 2, memory_limit: 128000,
    })
    if (result.status.id === 13) throw new AppError(503, 'Judge tạm thời không khả dụng')
    const actualOutput = (result.stdout ?? '').trim().replace(/\r\n/g, '\n')
    const expectedOutput = normalizedExpected
    const passed = (result.status.id === 3 || result.status.id === 4) && actualOutput === expectedOutput
    return {
      passed,
      output: (result.stdout ?? '').slice(0, 4000),
      error: (result.compile_output ?? result.stderr ?? '').slice(0, 4000),
      status: result.status.description
    }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError(503, 'Không thể chạy thử với Judge')
  }
}

export async function verifyProgrammingDraft(questions: ProgrammingQuestion[], language: ProgrammingQuestion['language']) {
  const verified: ProgrammingQuestion[] = []
  const checkFirstCase = async (question: ProgrammingQuestion, questionIndex: number) => {
    if (question.language !== language || !question.testCases.length ||
      new Set(question.testCases.map(test => test.input)).size !== question.testCases.length) {
      logger.warn('AI programming practice failed structural verification', { questionIndex })
      return false
    }
    return verifyReferenceOnce({ policy: 'practice-first-case-v1', question }, async () => {
      const result = await runCase(question.referenceSolution, language, question.testCases[0])
      if (result.isUnavailable) {
        throw new AppError(503, 'Judge tạm thời không khả dụng; chưa thể xác minh bài lập trình')
      }
      if (!result.passed) logger.warn('AI programming practice failed initial Judge check', {
        questionIndex, testCaseIndex: 0, outcome: result.outcome, judgeStatusId: result.judgeStatusId,
      })
      return result.passed
    })
  }
  for (let start = 0; start < questions.length; start += REFERENCE_CHECK_BATCH_SIZE) {
    const batch = questions.slice(start, start + REFERENCE_CHECK_BATCH_SIZE)
    const passed = await Promise.all(batch.map((question, index) => checkFirstCase(question, start + index)))
    verified.push(...batch.filter((_question, index) => passed[index]))
  }
  return verified
}

/**
 * Runs each generated question's referenceSolution against all of its testCases on Judge0
 * in a single parallel pass (no AI retries) and replaces LLM-guessed expectedOutput
 * with the actual stdout produced by referenceSolution.
 */
export async function calibrateProgrammingDraft(questions: ProgrammingQuestion[], language: ProgrammingQuestion['language']) {
  const calibrated: ProgrammingQuestion[] = []
  let judgeUnavailable = false

  const calibrateOne = async (question: ProgrammingQuestion, questionIndex: number): Promise<ProgrammingQuestion | null> => {
    if (question.language !== language || !question.testCases.length ||
      new Set(question.testCases.map(test => test.input)).size !== question.testCases.length) {
      logger.warn('AI programming practice failed structural verification', { questionIndex })
      return null
    }
    const results = await Promise.all(
      question.testCases.map((test) => runCase(question.referenceSolution, language, test)),
    )
    const updatedCases: ProgrammingQuestion['testCases'] = []
    let correctedCount = 0
    for (let testCaseIndex = 0; testCaseIndex < question.testCases.length; testCaseIndex += 1) {
      const test = question.testCases[testCaseIndex]
      const result = results[testCaseIndex]
      if (result.isUnavailable) {
        judgeUnavailable = true
        return question
      }
      if (!result.executedOk || !result.actualOutput) {
        logger.warn('AI programming practice referenceSolution failed Judge calibration', {
          questionIndex, testCaseIndex, outcome: result.outcome, judgeStatusId: result.judgeStatusId,
          ...(result.compileOutput && { compileOutput: result.compileOutput }),
        })
        return null
      }
      const normalizedInput = normalizePracticeIoText(test.input)
      const originalExpected = normalizePracticeIoText(test.expectedOutput).trim()
      if (result.actualOutput !== originalExpected) correctedCount += 1
      updatedCases.push({ ...test, input: normalizedInput, expectedOutput: result.actualOutput })
    }
    if (correctedCount > 0) {
      logger.info('Calibrated AI programming practice expectedOutput from Judge0 referenceSolution', {
        questionIndex, correctedCount, totalTestCases: updatedCases.length,
      })
    }
    return { ...question, testCases: updatedCases }
  }

  for (let start = 0; start < questions.length; start += REFERENCE_CHECK_BATCH_SIZE) {
    const batch = questions.slice(start, start + REFERENCE_CHECK_BATCH_SIZE)
    const results = await Promise.all(batch.map((question, index) => calibrateOne(question, start + index)))
    for (const item of results) {
      if (item) calibrated.push(item)
    }
  }
  if (judgeUnavailable) {
    logger.warn('Judge0 unavailable during practice output calibration; keeping structurally valid drafts')
  }
  return calibrated
}

function isUnmodifiedStarter(sourceCode: string, question: ProgrammingQuestion): boolean {
  const trimmed = sourceCode.trim()
  if (!trimmed) return true
  if (trimmed !== question.starterCode.trim()) return false
  return !/\b(?:System\.out|printf|puts|cout)\b/.test(trimmed)
}

export async function gradeProgrammingPracticeSet(entries: Array<{ sourceCode: string; question: ProgrammingQuestion }>) {
  const started = Date.now()
  const scores = entries.map(({ question }) => ({ passedTestCases: 0, totalTestCases: question.testCases.length }))
  const compileFailed = new Array<boolean>(entries.length).fill(false)
  const tasks = entries.flatMap(({ sourceCode, question }, index) =>
    isUnmodifiedStarter(sourceCode, question)
      ? []
      : question.testCases.map(test => ({ sourceCode, language: question.language, test, index })))
  let next = 0
  let unavailable = false
  const workers = Math.min(PRACTICE_GRADING_WORKERS, tasks.length)
  if (workers > 0) {
    await Promise.all(Array.from({ length: workers }, async () => {
      while (next < tasks.length && !unavailable) {
        const { sourceCode, language, test, index } = tasks[next++]
        if (compileFailed[index]) continue
        const result = await runCase(sourceCode, language, test)
        if (result.isUnavailable) unavailable = true
        if (result.outcome === 'COMPILE_ERROR') compileFailed[index] = true
        if (result.passed) scores[index].passedTestCases++
      }
    }))
  }
  if (unavailable) throw new AppError(503, 'Không thể chấm bài lập trình với Judge')
  logger.info('Programming practice grading completed', {
    questions: entries.length, testCases: tasks.length, workers, elapsedMs: Date.now() - started,
  })
  return scores.map(result => ({ ...result, score: Number(result.passedTestCases === result.totalTestCases) }))
}

export async function gradeProgrammingPractice(sourceCode: string, question: ProgrammingQuestion) {
  const [result] = await gradeProgrammingPracticeSet([{ sourceCode, question }])
  return result
}
