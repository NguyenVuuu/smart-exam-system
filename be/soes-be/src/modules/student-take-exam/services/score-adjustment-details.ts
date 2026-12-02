import { readProgrammingEvidence } from '../../teacher-exams/services/programming-adjustment-evidence'

export interface StudentAdjustedQuestion {
  questionId: string; questionNumber: number | null; title: string; questionContent?: string;
  explanation: string; scoreBefore: number | null; scoreAfter: number | null; maxScore: number | null;
  solutionRequirements?: string | null; sourceCode?: string;
  options?: Array<{ label: string; content: string; wasConfiguredCorrect: boolean; wasSelected: boolean; confirmedCorrect: boolean | null }>;
  testCases?: Array<{ input: string; expectedOutput: string; actualOutput: string | null; status: string }>;
  hiddenTestCaseCount: number;
}

export function studentAdjustmentQuestions(stored: string | null, attemptId: string, reason: string,
  questionNumbers: Map<string, number>, allowDetails: boolean): StudentAdjustedQuestion[] {
  if (!stored || !allowDetails) return []
  const snapshot = readProgrammingEvidence(stored)
  if (!snapshot || snapshot.attemptId !== attemptId) return []
  return snapshot.questions.map(question => ({
    questionId: question.examQuestionId,
    questionNumber: question.questionNumber ?? questionNumbers.get(question.examQuestionId) ?? null,
    title: question.questionTitle,
    questionContent: question.questionContent,
    explanation: question.feedback?.explanation || reason,
    scoreBefore: question.scoreBefore ?? null, scoreAfter: question.feedback?.scoreAfter ?? null, maxScore: question.maxScore ?? null,
    ...(question.solutionRequirements ? { solutionRequirements: question.solutionRequirements } : {}),
    ...(question.sourceCode !== undefined ? { sourceCode: question.sourceCode } : {}),
    ...(question.answerOptions ? { options: question.answerOptions.map(option => ({ label: option.label, content: option.content,
      wasConfiguredCorrect: option.isConfiguredCorrect, wasSelected: option.isSelected,
      confirmedCorrect: question.feedback?.correctedOptionIds ? question.feedback.correctedOptionIds.includes(option.id) : null })) } : {}),
    ...(question.testCases ? { testCases: question.testCases.filter(test => !test.isHidden).map(test => ({
      input: test.input, expectedOutput: test.expectedOutput, actualOutput: test.actualOutput, status: test.status,
    })) } : {}),
    hiddenTestCaseCount: question.testCases?.filter(test => test.isHidden).length ?? 0,
  }))
}
