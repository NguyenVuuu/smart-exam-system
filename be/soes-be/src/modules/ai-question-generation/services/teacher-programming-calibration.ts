import { judge0Service } from '../../../lib/judge0'
import { logger } from '../../../lib/logger'
import { normalizePracticeCodeText, normalizePracticeIoText } from '../../ai-agents/services/programming-practice.service'
import type { GeneratedQuestion } from '../schemas/generated-question.schema'

const TEACHER_CALIBRATION_BATCH_SIZE = 5

function ensureStandardHeaders(code: string, language: NonNullable<GeneratedQuestion['language']>): string {
  const normalized = normalizePracticeCodeText(code, language)
  if (language === 'CPP') {
    const mapping: Array<[RegExp, string]> = [
      [/\b(cin|cout|cerr|endl)\b/, 'iostream'],
      [/\b(fixed|setprecision|setw)\b/, 'iomanip'],
      [/\b(stringstream|istringstream|ostringstream)\b/, 'sstream'],
      [/\b(sort|reverse|find|count|lower_bound|upper_bound|min|max)\s*\(/, 'algorithm'],
      [/\b(accumulate)\s*\(/, 'numeric'],
      [/\bvector\b/, 'vector'],
      [/\b(string|getline|to_string)\b/, 'string'],
      [/\b(sqrt|pow|abs|ceil|floor|round)\s*\(/, 'cmath'],
    ]
    const missing = mapping
      .filter(([pattern, header]) => pattern.test(normalized) && !normalized.includes(`#include <${header}>`))
      .map(([, header]) => `#include <${header}>`)
    return missing.length ? `${missing.join('\n')}\n${normalized.trimStart()}` : normalized
  }
  if (language === 'C') {
    const mapping: Array<[RegExp, string]> = [
      [/\b(printf|scanf|puts|gets|fgets|FILE|EOF)\b/, 'stdio.h'],
      [/\b(strlen|strcmp|strcpy|strcat|memcpy|memset|strtok)\b/, 'string.h'],
      [/\b(malloc|calloc|realloc|free|abs|atoi|qsort)\b/, 'stdlib.h'],
      [/\b(sqrt|pow|ceil|floor|round)\b/, 'math.h'],
    ]
    const missing = mapping
      .filter(([pattern, header]) => pattern.test(normalized) && !normalized.includes(`#include <${header}>`))
      .map(([, header]) => `#include <${header}>`)
    return missing.length ? `${missing.join('\n')}\n${normalized.trimStart()}` : normalized
  }
  if (language === 'JAVA') {
    if (/\b(Scanner|Arrays|Collections|ArrayList|List|Map|Set|HashMap|HashSet)\b/.test(normalized) &&
      !/import\s+java\.util\.\*/.test(normalized) && !/import\s+java\.util\.Scanner/.test(normalized)) {
      return `import java.util.*;\n${normalized.trimStart()}`
    }
  }
  return normalized
}

function syncSampleOutputInContent(content: string, previousOutput: string, calibratedOutput: string): string {
  if (!previousOutput || previousOutput === calibratedOutput) return content
  const sampleOutputRe = /(Output:\s*\r?\n```[^\r\n]*\r?\n)([\s\S]*?)(\r?\n```)/i
  return content.replace(sampleOutputRe, (full, prefix: string, body: string, suffix: string) => {
    const trimmedBody = body.trim().replace(/\r\n/g, '\n')
    return trimmedBody === previousOutput ? `${prefix}${calibratedOutput}${suffix}` : full
  })
}

async function calibrateSingleTeacherQuestion(question: GeneratedQuestion, questionIndex: number): Promise<GeneratedQuestion> {
  const { referenceSolution, ...cleanQuestion } = question
  if (question.type !== 'PROGRAMMING' || !question.language || !question.testCases.length) {
    return cleanQuestion
  }

  const normalizedCases = question.testCases.map((tc) => ({
    ...tc,
    input: normalizePracticeIoText(tc.input),
    expectedOutput: normalizePracticeIoText(tc.expectedOutput).trim(),
  }))

  const rawSolution = (referenceSolution ?? '').trim()
  if (!rawSolution) {
    return { ...cleanQuestion, testCases: normalizedCases }
  }

  const sourceCode = ensureStandardHeaders(rawSolution, question.language)
  const results = await Promise.all(
    normalizedCases.map(async (tc) => {
      try {
        const res = await judge0Service.submitAndPoll({
          source_code: sourceCode,
          language_id: question.language!,
          stdin: tc.input,
          expected_output: tc.expectedOutput,
          cpu_time_limit: Math.min(5, Math.max(1, Math.ceil((question.timeLimitMs || 2000) / 1000))),
          memory_limit: 128000,
        })
        if (res.status.id === 13) return { ok: false, unavailable: true, stdout: '', error: 'Judge unavailable' }
        const ok = res.status.id === 3 || res.status.id === 4
        const stdout = (res.stdout ?? '').trim().replace(/\r\n/g, '\n')
        const error = (res.compile_output ?? res.stderr ?? '').trim().slice(0, 200)
        return { ok: ok && stdout.length > 0, unavailable: false, stdout, error }
      } catch (err) {
        return { ok: false, unavailable: true, stdout: '', error: err instanceof Error ? err.message : String(err) }
      }
    }),
  )

  if (results.some((r) => r.unavailable)) {
    logger.warn('Judge0 unavailable during teacher programming calibration; keeping normalized draft', { questionIndex })
    return { ...cleanQuestion, testCases: normalizedCases }
  }

  if (results.some((r) => !r.ok)) {
    const failed = results.find((r) => !r.ok)
    logger.warn('Teacher programming referenceSolution failed Judge0 calibration; keeping normalized draft', {
      questionIndex, error: failed?.error,
    })
    return { ...cleanQuestion, testCases: normalizedCases }
  }

  let correctedCount = 0
  let updatedContent = cleanQuestion.content
  const calibratedCases = normalizedCases.map((tc, idx) => {
    const actual = results[idx].stdout
    if (actual !== tc.expectedOutput) {
      correctedCount += 1
      if (!tc.isHidden) {
        updatedContent = syncSampleOutputInContent(updatedContent, tc.expectedOutput, actual)
      }
    }
    return { ...tc, expectedOutput: actual }
  })

  if (correctedCount > 0) {
    logger.info('Calibrated teacher AI programming expectedOutput from Judge0 referenceSolution', {
      questionIndex, correctedCount, totalTestCases: calibratedCases.length,
    })
  }

  return { ...cleanQuestion, content: updatedContent, testCases: calibratedCases }
}

/**
 * Runs a single parallel Judge0 pass on any PROGRAMMING questions (from both PROGRAMMING-only
 * and mixed ALL teacher generations) to calibrate expectedOutput from referenceSolution.
 * Strips internal referenceSolution before returning so downstream DB/FE contracts stay unchanged.
 */
export async function calibrateTeacherProgrammingQuestions(questions: GeneratedQuestion[]): Promise<GeneratedQuestion[]> {
  const output: GeneratedQuestion[] = new Array(questions.length)
  for (let start = 0; start < questions.length; start += TEACHER_CALIBRATION_BATCH_SIZE) {
    const batch = questions.slice(start, start + TEACHER_CALIBRATION_BATCH_SIZE)
    const calibrated = await Promise.all(
      batch.map((question, offset) => calibrateSingleTeacherQuestion(question, start + offset)),
    )
    calibrated.forEach((item, offset) => {
      output[start + offset] = item
    })
  }
  return output
}
