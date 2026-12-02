export interface StudentAdjustedQuestion {
  questionId: string; questionNumber: number | null; title: string; questionContent?: string;
  explanation: string; scoreBefore: number | null; scoreAfter: number | null; maxScore: number | null;
  solutionRequirements?: string | null; sourceCode?: string;
  options?: Array<{ label: string; content: string; wasConfiguredCorrect: boolean; wasSelected: boolean; confirmedCorrect: boolean | null }>;
  testCases?: Array<{ input: string; expectedOutput: string; actualOutput: string | null; status: string }>;
  hiddenTestCaseCount: number;
}
