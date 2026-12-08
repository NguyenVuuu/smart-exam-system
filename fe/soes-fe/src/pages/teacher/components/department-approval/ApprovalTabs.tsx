import type { ApprovalKind } from '../../types/teacher-approval.types'

interface ApprovalTabsProps {
  activeKind: ApprovalKind
  onSelectKind: (kind: ApprovalKind) => void
  canReviewQuestions: boolean
  canReviewExams: boolean
  questionCount: number
  examCount: number
  approvedExamCount: number
}

export default function ApprovalTabs({
  activeKind,
  onSelectKind,
  canReviewQuestions,
  canReviewExams,
  questionCount,
  examCount,
  approvedExamCount,
}: ApprovalTabsProps) {
  return (
    <div className="flex w-full flex-wrap gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-100 sm:inline-flex sm:w-auto sm:flex-nowrap sm:rounded-full">
      {canReviewQuestions && (
        <button
          type="button"
          onClick={() => onSelectKind('QUESTION')}
          className={`min-w-fit flex-1 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:flex-initial sm:rounded-full sm:px-4 sm:py-2.5 ${
            activeKind === 'QUESTION'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          Câu hỏi chờ duyệt ({questionCount})
        </button>
      )}
      {canReviewExams && (
        <button
          type="button"
          onClick={() => onSelectKind('EXAM')}
          className={`min-w-fit flex-1 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:flex-initial sm:rounded-full sm:px-4 sm:py-2.5 ${
            activeKind === 'EXAM'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          Đề cuối kỳ ({examCount})
        </button>
      )}
      {canReviewExams && (
        <button
          type="button"
          onClick={() => onSelectKind('APPROVED_EXAM')}
          className={`min-w-fit flex-1 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:flex-initial sm:rounded-full sm:px-4 sm:py-2.5 ${
            activeKind === 'APPROVED_EXAM'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
              : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          Đề đã duyệt ({approvedExamCount})
        </button>
      )}
    </div>
  )
}
