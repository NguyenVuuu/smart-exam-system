import { CheckCircle2, Clock, FileCheck } from 'lucide-react'
import type { AttemptResult, AttemptStatus } from '../../api/student-take-exam.api'
import { getAttemptEndedByLabel, getAttemptStatusLabel } from '../../utils/attemptStatus'

interface ExamAttemptMetadataSectionProps {
  status: AttemptStatus
  result?: AttemptResult
  isCompleted: boolean
  isSubmitted: boolean
  isExpired: boolean
  isGraded: boolean
  isGrading: boolean
  formatDateTime: (iso: string | null | undefined) => string
  formatDuration: (startedAt: string | null | undefined, submittedAt: string | null | undefined) => string
}

export default function ExamAttemptMetadataSection({
  status,
  result,
  isCompleted,
  isSubmitted,
  isExpired,
  isGraded,
  isGrading,
  formatDateTime,
  formatDuration,
}: ExamAttemptMetadataSectionProps) {
  return (
    <>
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm md:flex-row md:items-center">
        <h1 className="text-xl font-bold tracking-tight text-gray-900">Kết quả bài thi</h1>

        <div className="flex flex-wrap items-center gap-3">
          {isGraded && (
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 size={13} />
              {getAttemptStatusLabel(status.status)}
            </span>
          )}
          {!isGraded && isGrading && (
            <span className="rounded-full border border-blue-200 bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              {getAttemptStatusLabel(status.status)}
            </span>
          )}
          {!isGraded && !isGrading && isSubmitted && (
            <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 size={13} />
              Đã nộp bài
            </span>
          )}
          {!isGraded && !isGrading && isExpired && (
            <span className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <Clock size={13} />
              {getAttemptStatusLabel(status.status)}
            </span>
          )}
          {!isGraded && !isGrading && !isSubmitted && !isExpired && status.status !== 'INVALIDATED' && (
            <span className="rounded-full border border-blue-200 bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              {getAttemptStatusLabel(status.status)}
            </span>
          )}
          {status.status === 'INVALIDATED' && (
            <span className="rounded-full border border-rose-200 bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
              Bài thi bị hủy
            </span>
          )}
          {status.endedBy === 'PROCTOR' && status.status !== 'INVALIDATED' && (
            <span className="rounded-full border border-amber-200 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              Giám thị buộc nộp
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Trạng thái</span>
          <p className="text-lg font-bold text-gray-900">{getAttemptStatusLabel(status.status)}</p>
          <span className="text-[11px] text-gray-400">
            {status.endedBy ? `Kết thúc bởi: ${getAttemptEndedByLabel(status.endedBy)}` : '—'}
          </span>
        </div>

        <div className="space-y-2 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Số câu đã làm</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-gray-900">{status.answeredCount}</span>
            <span className="text-xs text-gray-400">/ {status.totalQuestionCount} câu</span>
          </div>
          <span className="text-[11px] text-gray-400">
            {status.totalQuestionCount > 0
              ? `${Math.round((status.answeredCount / status.totalQuestionCount) * 100)}% hoàn thành`
              : '—'}
          </span>
        </div>

        <div className="space-y-2 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Thời điểm nộp bài</span>
          <p className="text-sm font-bold leading-snug text-gray-900">{formatDateTime(status.submittedAt)}</p>
        </div>

        <div className="space-y-2 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
            <Clock size={13} /> Thời gian làm bài
          </span>
          <p className="text-sm font-bold leading-snug text-gray-900">
            {formatDuration(status.startedAt, status.submittedAt)}
          </p>
          <span className="text-[11px] text-gray-400">Bắt đầu: {formatDateTime(status.startedAt)}</span>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-900">
          <FileCheck size={16} className="text-blue-600" />
          Thông tin chi tiết lần làm bài
        </h2>

        <div className="grid grid-cols-1 gap-4 text-xs text-gray-700 sm:grid-cols-2">
          <div className="space-y-3">
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Mã attempt</span>
              <span className="truncate font-mono font-semibold">{status.attemptId}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Trạng thái</span>
              <span className="font-semibold">{getAttemptStatusLabel(status.status)}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Kết thúc bởi</span>
              <span className="font-semibold">{getAttemptEndedByLabel(status.endedBy)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Thời gian bắt đầu</span>
              <span className="font-semibold">{formatDateTime(status.startedAt)}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Deadline attempt</span>
              <span className="font-semibold">{formatDateTime(status.deadlineAt)}</span>
            </div>
            <div className="flex justify-between gap-2 border-b border-dashed border-gray-100 pb-2">
              <span className="text-gray-500">Thời điểm nộp</span>
              <span className="font-semibold">{formatDateTime(status.submittedAt)}</span>
            </div>
          </div>
        </div>

        {!isCompleted && !isExpired && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Bài thi chưa được nộp hoàn chỉnh. Kết quả điểm số sẽ được công bố sau khi giáo viên chấm bài.
          </div>
        )}

        {result?.available && result.reviewPolicy === 'NONE' && (
          <div className="mt-3 rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600">
            Ca thi chỉ công bố điểm, không cho phép xem lại bài làm.
          </div>
        )}
      </div>
    </>
  )
}
