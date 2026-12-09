import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import ExamAction from './components/exam-detail/ExamAction'
import ExamEmpty from './components/exam-detail/ExamEmpty'
import ExamError from './components/exam-detail/ExamError'
import ExamHeader from './components/exam-detail/ExamHeader'
import ExamInformation from './components/exam-detail/ExamInformation'
import ExamLoading from './components/exam-detail/ExamLoading'
import ExamStatusCard from './components/exam-detail/ExamStatusCard'
import StudentLayout from './components/StudentLayout'
import StudentProctorChatWidget from './components/take-exam/StudentProctorChatWidget'
import { useExamDetail } from './hooks/exam-detail/useExamDetail'

export default function StudentExamDetailPage() {
  const { courseOfferingId, scheduleId } = useParams<{
    courseOfferingId: string
    scheduleId: string
  }>()

  const navigate = useNavigate()
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const { data, isLoading, error, refetch } = useExamDetail(
    courseOfferingId ?? '',
    scheduleId ?? '',
  )

  function handleBack() {
    navigate(`/student/course-offerings/${courseOfferingId ?? ''}`, {
      state: { activeTab: 'timeline' },
    })
  }

  return (
    <StudentLayout>
          {/* Back button */}
          <button
            onClick={handleBack}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 mb-4 transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Quay lại lớp học</span>
          </button>

          {/* Loading */}
          {isLoading && <ExamLoading />}

          {/* Error */}
          {!isLoading && error && (
            <ExamError message={error} onRetry={refetch} />
          )}

          {/* Empty / not found */}
          {!isLoading && !error && !data && (
            <ExamEmpty onBack={handleBack} />
          )}

          {/* Content */}
          {!isLoading && !error && data && (
            <div className="flex flex-col gap-4">
              <ExamHeader data={data} />
              <ExamStatusCard data={data} />
              <ExamInformation data={data} />
              <div className="flex justify-end">
                <ExamAction data={data} />
              </div>
              {scheduleId && (
                <StudentProctorChatWidget
                  scheduleId={scheduleId}
                  readOnly={
                    !data.canResume &&
                    (new Date(data.endTime).getTime() <= nowMs ||
                      nowMs < new Date(data.startTime).getTime() - 15 * 60_000)
                  }
                  readOnlyMessage={
                    nowMs < new Date(data.startTime).getTime() - 15 * 60_000
                      ? 'Phòng chat hỗ trợ sẽ mở trước giờ thi 15 phút.'
                      : 'Ca thi đã kết thúc — bạn chỉ có thể xem lại lịch sử trao đổi.'
                  }
                />
              )}
            </div>
          )}
    </StudentLayout>
  )
}
