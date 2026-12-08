import { MessageSquareWarning } from 'lucide-react'
import type { GradeAppeal } from '../../api/student-take-exam.api'

interface ExamGradeAppealCardProps {
  appeals: GradeAppeal[]
  appealReason: string
  onAppealReasonChange: (value: string) => void
  isSubmitting: boolean
  hasAnyAppeal: boolean
  hasOpenAppeal: boolean
  onSubmit: () => void
  formatDateTime: (iso: string | null | undefined) => string
}

function appealStatusLabel(status: GradeAppeal['status']) {
  switch (status) {
    case 'PENDING':
      return 'Chờ giảng viên xem'
    case 'IN_REVIEW':
      return 'Đang xem xét'
    case 'RESOLVED':
      return 'Đã xử lý'
    case 'REJECTED':
      return 'Từ chối'
    default:
      return status
  }
}

export default function ExamGradeAppealCard({
  appeals,
  appealReason,
  onAppealReasonChange,
  isSubmitting,
  hasAnyAppeal,
  hasOpenAppeal,
  onSubmit,
  formatDateTime,
}: ExamGradeAppealCardProps) {
  return (
    <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
          <MessageSquareWarning size={16} className="text-amber-600" />
          Phúc khảo điểm
        </h2>
        {hasOpenAppeal && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-700">
            Đang chờ xử lý
          </span>
        )}
      </div>

      {appeals.length > 0 && (
        <div className="space-y-2">
          {appeals.map((appeal) => (
            <div
              key={appeal.id}
              className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">{appealStatusLabel(appeal.status)}</span>
                <span className="text-slate-400">{formatDateTime(appeal.createdAt)}</span>
              </div>
              <p className="mt-2 leading-5">{appeal.reason}</p>
              {appeal.teacherReply && (
                <p className="mt-2 rounded-lg bg-white px-3 py-2 text-slate-600">
                  Phản hồi: {appeal.teacherReply}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {!hasAnyAppeal && (
        <div className="space-y-3">
          <textarea
            value={appealReason}
            onChange={(event) => onAppealReasonChange(event.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            placeholder="Nhập lý do phúc khảo cho toàn bộ bài kiểm tra, ví dụ: em muốn giảng viên rà soát lại điểm bài làm, quá trình chấm tự động hoặc sự cố khi làm bài..."
          />
          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-blue-600 px-4 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? 'Đang gửi...' : 'Gửi phúc khảo'}
          </button>
        </div>
      )}
    </div>
  )
}
