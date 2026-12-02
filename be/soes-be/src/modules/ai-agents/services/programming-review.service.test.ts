import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import * as audit from '../../audit-logs/audit-log.writer'
import * as repo from '../repositories/programming-review.repository'
import * as workflow from './requirement-review.workflow'
import { reviewProgrammingSubmission } from './programming-review.service'

test('programming review delegates the selected submission to the requirement workflow', async () => {
  const submission = {
    id: 'submission-1', sourceCode: 'int main() { return 0; }', language: 'C', status: 'ACCEPTED',
    passedTestCases: 1, totalTestCases: 1, compilerOutput: null, testResults: [],
    examQuestion: { title: 'encrypted-title', content: 'encrypted-content' },
  }
  const find = mock.method(repo, 'findReviewableSubmission', async () => submission as never)
  const write = mock.method(audit, 'writeAuditLog', async () => undefined as never)
  const analyze = mock.method(workflow, 'analyzeRequirementSubmission', async (submissionId: string) => {
    assert.equal(submissionId, 'submission-1')
    return { status: 'COMPLIANT' } as never
  })
  try {
    const result = await reviewProgrammingSubmission('teacher-1', 'user-1', 'attempt-1', 'question-1')
    assert.deepEqual(result, { status: 'COMPLIANT' })
    assert.equal(analyze.mock.callCount(), 1)
  } finally {
    find.mock.restore()
    write.mock.restore()
    analyze.mock.restore()
  }
})
