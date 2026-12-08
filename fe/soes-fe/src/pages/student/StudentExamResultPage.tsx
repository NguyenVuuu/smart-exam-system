import { ArrowLeft, XCircle } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getSocket } from '../../api/socket'
import StudentLayout from './components/StudentLayout'
import ExamAttemptMetadataSection from './components/exam-result/ExamAttemptMetadataSection'
import ExamGradeAppealCard from './components/exam-result/ExamGradeAppealCard'
import ExamReviewPanel from './components/exam-result/ExamReviewPanel'
import ExamScorePanel from './components/exam-result/ExamScorePanel'
import { useGetExamAttemptResult, useGetExamAttemptStatus } from './hooks/take-exam/useTakeExamApi'
import { useStudentGradeAppeals } from './hooks/useStudentGradeAppeals'
import { isCompletedAttemptStatus } from './utils/attemptStatus'

function formatDateTime(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatDuration(startedAt: string | null | undefined, submittedAt: string | null | undefined) {
  if (!startedAt || !submittedAt) return '—'
  const diffMs = new Date(submittedAt).getTime() - new Date(startedAt).getTime()
  if (Number.isNaN(diffMs) || diffMs < 0) return '—'
  const minutes = Math.floor(diffMs / 60000)
  const seconds = Math.floor((diffMs % 60000) / 1000)
  return `${minutes} phút ${seconds} giây`
}

export default function StudentExamResultPage() {
  const { courseOfferingId, scheduleId } = useParams<{
    courseOfferingId: string
    scheduleId: string
  }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const attemptId: string | undefined =
    (location.state as { attemptId?: string } | null)?.attemptId ?? searchParams.get('attemptId') ?? undefined

  const { data: status, isLoading, error } = useGetExamAttemptStatus(
    scheduleId ?? '',
    attemptId ?? '',
    !!scheduleId && !!attemptId,
  )
  const { data: result, error: resultError, refetch: refetchResult } = useGetExamAttemptResult(
    scheduleId ?? '',
    attemptId ?? '',
    !!scheduleId && !!attemptId,
  )
  const {
    appeals,
    reason: appealReason,
    setReason: setAppealReason,
    isSubmitting: isAppealSubmitting,
    hasAnyAppeal,
    hasOpenAppeal,
    submit: handleCreateAppeal,
  } = useStudentGradeAppeals(scheduleId, attemptId)

  useEffect(() => {
    if (!scheduleId || !attemptId) return
    const socket = getSocket()
    const refreshIfCurrentAttempt = (payload: { scheduleId?: string; attemptId?: string }) => {
      if (payload.scheduleId === scheduleId && payload.attemptId === attemptId) {
        void refetchResult()
      }
    }
    socket.on('grade_appeal:updated', refreshIfCurrentAttempt)
    socket.on('exam_score:finalized', refreshIfCurrentAttempt)
    return () => {
      socket.off('grade_appeal:updated', refreshIfCurrentAttempt)
      socket.off('exam_score:finalized', refreshIfCurrentAttempt)
    }
  }, [attemptId, refetchResult, scheduleId])

  useEffect(() => {
    if (!result?.reviewAvailableAt || result.reviewAvailable) return
    const unlockAt = new Date(result.reviewAvailableAt).getTime()
    const delay = Math.max(0, unlockAt - Date.now()) + 1_000
    const timer = window.setTimeout(() => void refetchResult(), delay)
    return () => window.clearTimeout(timer)
  }, [refetchResult, result?.reviewAvailable, result?.reviewAvailableAt])

  const handleBack = () => {
    if (courseOfferingId) {
      navigate(`/student/course-offerings/${courseOfferingId}`, {
        state: { activeTab: 'timeline' },
      })
    } else {
      navigate('/student')
    }
  }

  const isCompleted = status ? isCompletedAttemptStatus(status.status) : false
  const isSubmitted = status?.status === 'SUBMITTED'
  const isExpired = status?.status === 'EXPIRED' || status?.status === 'AUTO_SUBMITTED'
  const isGraded = status?.status === 'GRADED' || status?.status === 'PUBLISHED'
  const isGrading = status?.status === 'GRADING'

  return (
    <StudentLayout mainClassName="space-y-6">
      <button
        type="button"
        onClick={handleBack}
        className="flex items-center gap-1.5 text-xs font-medium text-gray-500 transition-colors hover:text-gray-800 cursor-pointer"
      >
        <ArrowLeft size={16} />
        <span>Quay lại chi tiết bài thi</span>
      </button>

      {isLoading && (
        <div className="flex items-center justify-center py-20 text-sm text-gray-400">
          Đang tải kết quả bài thi...
        </div>
      )}

      {(error || (!isLoading && !attemptId)) && (
        <div className="flex flex-col items-center justify-center gap-3 py-20">
          <XCircle size={40} className="text-rose-400" />
          <p className="text-sm text-gray-500">Không tìm thấy kết quả bài thi.</p>
          <button
            type="button"
            onClick={handleBack}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer"
          >
            Quay lại
          </button>
        </div>
      )}

      {status && (
        <>
          {resultError && status.status !== 'INVALIDATED' && (
            <div className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
              Không thể tải điểm và thông tin phúc khảo của bài thi. Vui lòng thử lại sau hoặc liên hệ quản trị viên.
            </div>
          )}
          {status.status === 'INVALIDATED' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800" role="alert">
              Bài thi đã bị giám thị hủy do vi phạm. Lý do: {status.invalidationReason ?? 'Xem thông báo để biết chi tiết.'} Liên hệ giảng viên nếu cần được xem xét.
            </div>
          )}
          {status.totalQuestionCount === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
              Lượt thi này không được ghi nhận câu hỏi nào, nên không có bài làm để xem. Hãy kiểm tra lại ca thi hoặc lượt thi đã chọn.
            </div>
          )}
          {status.endedBy === 'PROCTOR' && status.status !== 'INVALIDATED' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800">
              <span className="mb-1 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold">
                Giám thị buộc nộp
              </span>
              <p>Các câu trả lời đã lưu được giữ lại để chấm và xem xét.</p>
              <p className="mt-1">Lý do: {status.forceSubmitReason ?? 'Xem thông báo để biết chi tiết.'}</p>
            </div>
          )}

          {result && <ExamScorePanel result={result} />}
          {result && status.totalQuestionCount > 0 && scheduleId && attemptId && (
            <ExamReviewPanel result={result} scheduleId={scheduleId} attemptId={attemptId} />
          )}
          {result?.available && status.status !== 'INVALIDATED' && status.totalQuestionCount > 0 && (
            <ExamGradeAppealCard
              appeals={appeals}
              appealReason={appealReason}
              onAppealReasonChange={setAppealReason}
              isSubmitting={isAppealSubmitting}
              hasAnyAppeal={hasAnyAppeal}
              hasOpenAppeal={hasOpenAppeal}
              onSubmit={handleCreateAppeal}
              formatDateTime={formatDateTime}
            />
          )}

          <ExamAttemptMetadataSection
            status={status}
            result={result}
            isCompleted={isCompleted}
            isSubmitted={isSubmitted}
            isExpired={isExpired}
            isGraded={isGraded}
            isGrading={isGrading}
            formatDateTime={formatDateTime}
            formatDuration={formatDuration}
          />
        </>
      )}
    </StudentLayout>
  )
}
