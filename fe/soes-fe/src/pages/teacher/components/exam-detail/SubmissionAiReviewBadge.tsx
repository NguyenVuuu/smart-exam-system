import type { ExamSubmission } from '../../types/teacher-exam.types'

export default function SubmissionAiReviewBadge({ submission, onOpen }: { submission: ExamSubmission; onOpen: () => void }) {
  const counts = submission.aiRequirementReview
  if (!counts || !counts.flagged && !counts.uncertain && !counts.pending) return null
  return <button type="button" onClick={onOpen} className={`mt-1 w-fit rounded px-2 py-1 text-left text-[11px] font-semibold ${counts.unviewed ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-blue-50 text-blue-800'}`}>
    {counts.flagged ? `AI: ${counts.flagged} câu cần rà soát yêu cầu` : counts.uncertain ? `AI: ${counts.uncertain} câu chưa đủ căn cứ` : 'AI: đang chờ phân tích yêu cầu'}
  </button>
}
