import type { CourseReviewTab } from './CourseExamReviewSection'
import {
  CourseReviewUnavailable,
  CourseViolationLog,
} from './CourseExamReviewSection'
import type { ExamDetailTab } from './ExamDetailTabsNav'
import { ExamOverviewTab } from './ExamOverviewTab'
import { ExamProctoringTab } from './ExamProctoringTab'
import ExamSessionsTab from './ExamSessionsTab'
import { ExamSubmissionsTab } from './ExamSubmissionsTab'
import { ExamSubmissionsReadOnlyTab } from './ExamSubmissionsReadOnlyTab'
import type {
  Exam,
  ExamSchedule,
  ExamSubmission,
  ResultReleaseMode,
} from '../../types/teacher-exam.types'
import type { useTeacherExamSubmissions } from '../../hooks/useTeacherExamSubmissions'
import type { useTeacherExamViolations } from '../../hooks/useTeacherExamViolations'
import { resolveApiMediaUrl } from '../../../../utils/media-url'

interface ExamDetailTabContentProps {
  isFinalManagementView: boolean
  isCourseSubmissionView: boolean
  courseReviewTab: CourseReviewTab
  activeTab: ExamDetailTab
  exam: Exam
  sessions: ExamSchedule[]
  visibleSessions: ExamSchedule[]
  selectedSession?: ExamSchedule | null
  selectedSessionId: string
  selectedSessionClosed: boolean
  reviewUnavailableTitle: string
  reviewUnavailableDescription: string
  resultReleaseText: string
  resultReleaseMode: ResultReleaseMode
  resultReleaseAt: string
  isResultsPublished: boolean
  violationData: ReturnType<typeof useTeacherExamViolations>
  submissionData: ReturnType<typeof useTeacherExamSubmissions>
  /** Violation data của ca dự phòng — chỉ có trong mode course-submissions khi có ca dự phòng */
  makeupViolationData?: ReturnType<typeof useTeacherExamViolations>
  onSelectSession: (sessionId: string) => void
  onViewEvidence: (url: string | null) => void
  onCreateSession: () => void
  onViewSession: (session: ExamSchedule) => void
  onEditSession: (session: ExamSchedule) => void
  onDeleteSession: (sessionId: string) => void
  onChangeResultReleaseMode: (mode: ResultReleaseMode) => void
  /** Mở modal tạo ca dự phòng — chỉ có trong mode course-submissions khi ca đã CLOSED */
  onOpenMakeupModal?: () => void
  onViewSubmission: (submission: ExamSubmission) => void
  onViewViolations: (submission: ExamSubmission) => void
  isTampered?: boolean
  isVerifyRequired?: boolean
}

export default function ExamDetailTabContent({
  isFinalManagementView,
  isCourseSubmissionView,
  courseReviewTab,
  activeTab,
  exam,
  sessions,
  visibleSessions,
  selectedSession,
  selectedSessionId,
  selectedSessionClosed,
  reviewUnavailableTitle,
  reviewUnavailableDescription,
  resultReleaseText,
  resultReleaseMode,
  resultReleaseAt,
  isResultsPublished,
  violationData,
  submissionData,
  makeupViolationData,
  onSelectSession,
  onViewEvidence,
  onCreateSession,
  onViewSession,
  onEditSession,
  onDeleteSession,
  onChangeResultReleaseMode,
  onOpenMakeupModal,
  onViewSubmission,
  onViewViolations,
  isTampered = false,
  isVerifyRequired = false,
}: ExamDetailTabContentProps) {
  if (isFinalManagementView) return null

  if (isCourseSubmissionView && courseReviewTab === 'violations') {
    return selectedSessionClosed ? (
      <CourseViolationLog
        violations={violationData.items}
        pagination={violationData.pagination}
        loading={violationData.loading}
        error={violationData.error}
        onPageChange={violationData.setPage}
        onRefresh={violationData.reload}
        onViewEvidence={onViewEvidence}
        makeupViolations={makeupViolationData?.items}
        makeupPagination={makeupViolationData?.pagination}
        makeupLoading={makeupViolationData?.loading}
        makeupError={makeupViolationData?.error ?? null}
        onMakeupPageChange={makeupViolationData?.setPage}
        onMakeupRefresh={makeupViolationData?.reload}
      />
    ) : (
      <CourseReviewUnavailable
        title={reviewUnavailableTitle}
        description={reviewUnavailableDescription}
      />
    )
  }

  switch (activeTab) {
    case 'sessions': {
      const isFinalExam = exam.category === 'FINAL'
      const canManageSchedules = !isFinalExam && Boolean(exam.capabilities?.canSchedule)
      return (
        <ExamSessionsTab
          sessions={sessions}
          onCreateSession={onCreateSession}
          onViewSession={onViewSession}
          onEditSession={onEditSession}
          onDeleteSession={onDeleteSession}
          canCreate={canManageSchedules}
          isTampered={isTampered}
          isVerifyRequired={isVerifyRequired}
        />
      )
    }
    case 'overview':
      return <ExamOverviewTab exam={exam} resultReleaseText={resultReleaseText} />
    case 'proctoring':
      return (
        <ExamProctoringTab
          violations={violationData.items}
          sessions={sessions}
          selectedSessionId={selectedSessionId}
          onSessionChange={onSelectSession}
          onViewEvidence={onViewEvidence}
          pagination={violationData.pagination}
          loading={violationData.loading}
          error={violationData.error}
          onPageChange={violationData.setPage}
          onRefresh={violationData.reload}
        />
      )
    case 'submissions':
    default:
      {
      // ── Mode management (trang đề thi): chỉ đọc, không cho chốt điểm ──
      if (!isCourseSubmissionView) {
        return (
          <ExamSubmissionsReadOnlyTab
            submissions={submissionData.items}
            sessions={visibleSessions}
            selectedSessionId={selectedSessionId}
            selectedSession={selectedSession}
            onSessionChange={onSelectSession}
            onViewSubmission={onViewSubmission}
            onViewViolations={onViewViolations}
            loading={submissionData.loading}
            pagination={submissionData.pagination}
            onPageChange={submissionData.setPage}
            canReview={selectedSessionClosed}
            showSessionSelector
            unavailableTitle={reviewUnavailableTitle}
            unavailableDescription={reviewUnavailableDescription}
            examId={exam.id}
          />
        )
      }

      // ── Mode course-submissions (trang lớp học phần): đầy đủ chức năng chốt điểm ──
      // Ca dự phòng chưa kết thúc → block chốt
      const pendingMakeup = visibleSessions.find(
        (s) => s.makeupOfScheduleId === selectedSessionId &&
          (s.status === 'SCHEDULED' || s.status === 'OPEN' || s.status === 'DRAFT'),
      )
      const hasPendingMakeup = Boolean(pendingMakeup)
      // Ca dự phòng (bất kỳ trạng thái nào) để hiển thị nút xem danh sách
      const anyMakeupSession = visibleSessions.find(
        (s) => s.makeupOfScheduleId === selectedSessionId,
      )
      return (
        <ExamSubmissionsTab
          submissions={submissionData.items}
          sessions={visibleSessions}
          selectedSessionId={selectedSessionId}
          onSessionChange={onSelectSession}
          resultReleaseText={resultReleaseText}
          resultReleaseMode={resultReleaseMode}
          resultReleaseAt={resultReleaseAt}
          isResultsPublished={isResultsPublished}
          onResultReleaseModeChange={onChangeResultReleaseMode}
          onResultReleaseAtChange={(at) =>
            void submissionData.release({
              mode: resultReleaseMode,
              releaseAt: at,
              published: isResultsPublished,
            })
          }
          onResultsPublishedChange={(pub) =>
            void submissionData.release({
              mode: resultReleaseMode,
              releaseAt: resultReleaseAt,
              published: pub,
            })
          }
          onViewSubmission={onViewSubmission}
          onViewViolations={onViewViolations}
          violationsByStudentId={[...violationData.allItems, ...(makeupViolationData?.allItems ?? [])].reduce<Record<string, Array<{ id: string; evidenceImageUrl: string }>>>((acc, v) => {
            if (v.evidenceImageUrl) {
              acc[v.studentId] = [...(acc[v.studentId] ?? []), { id: v.id, evidenceImageUrl: resolveApiMediaUrl(v.evidenceImageUrl) }]
            }
            return acc
          }, {})}
          onFinalizeOne={async (submission, score, reason, adjustmentType, evidenceUrls, violationIds, programmingEvidence) => {
            await submissionData.finalizeOne(submission.attemptId, score, reason, adjustmentType, evidenceUrls, violationIds, programmingEvidence)
          }}
          onPrepareFinalize={submissionData.prepareFinalize}
          onFinalizeAll={submissionData.finalizeMany}
          pendingFinalizeCount={submissionData.pendingFinalizeCount}
          hasPendingMakeup={hasPendingMakeup}
          makeupSessionStudents={anyMakeupSession?.targetStudents}
          makeupSession={anyMakeupSession ? {
            id: anyMakeupSession.id,
            status: anyMakeupSession.status,
            startTime: anyMakeupSession.startTime,
            endTime: anyMakeupSession.endTime,
          } : null}
          onOpenMakeupModal={onOpenMakeupModal}
          loading={submissionData.loading}
          pagination={submissionData.pagination}
          onPageChange={submissionData.setPage}
          canReview={selectedSessionClosed}
          showSessionSelector={false}
          unavailableTitle={reviewUnavailableTitle}
          unavailableDescription={reviewUnavailableDescription}
        />
      )
      }
  }
}
