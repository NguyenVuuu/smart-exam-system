import type { ProgrammingReview } from '../api/teacher-learning.api'

export type EvidencePart = 'REQUIREMENTS' | 'SOURCE_CODE' | 'TEST_CASES' | 'AI_REVIEW' | 'ANSWER_KEY'
export interface EvidenceFeedback { explanation: string; correctedOptionIds?: string[]; scoreAfter?: number }
export interface ProgrammingEvidenceSelection { submissionId: string; fingerprint: string; parts: EvidencePart[]; feedback?: EvidenceFeedback }
export interface ProgrammingEvidenceQuestion {
  submissionId: string; examQuestionId: string; submissionNo: number; submittedAt: string;
  questionTitle: string; language: string; status: string; fingerprint: string;
  questionContent?: string; solutionRequirements?: string | null; loopRequirement?: string | null;
  sourceCode?: string; passedTestCases?: number; totalTestCases?: number;
  aiReview?: ProgrammingReview | null; aiReviewedAt?: string | null;
  testCases?: Array<{ id: string; input: string; expectedOutput: string; actualOutput: string | null; status: string; isHidden: boolean; errorMessage: string | null }>;
  parts?: EvidencePart[];
  questionType?: string;
  questionNumber?: number | null; maxScore?: number; scoreBefore?: number; feedback?: EvidenceFeedback;
  answerOptions?: Array<{ id: string; label: string; content: string; isConfiguredCorrect: boolean; isSelected: boolean }>;
}
export interface ProgrammingEvidenceSnapshot {
  version: 1; capturedAt: string; attemptId: string; questions: ProgrammingEvidenceQuestion[];
}
