import { AlertTriangle, MessageCircle, RefreshCw, ShieldAlert, Video } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useDebounce } from 'use-debounce'
import AppSelect from '../../components/common/AppSelect'
import { formatDateTime } from '../../utils/date.utils'
import TeacherLayout from './components/TeacherLayout'
import TeacherPageHeader from './components/TeacherPageHeader'
import TeacherTablePanel from './components/TeacherTablePanel'
import TeacherToolbar from './components/TeacherToolbar'
import { ExamDetailBackButton } from './components/exam-detail/ExamDetailBackButton'
import EvidenceImageModal from './components/proctoring/EvidenceImageModal'
import ExtendTimeModal from './components/proctoring/ExtendTimeModal'
import ProctoringActionModal from './components/proctoring/ProctoringActionModal'
import LiveStreamPanel from './components/proctoring/LiveStreamPanel'
import ProctoringAssignmentPicker from './components/proctoring/ProctoringAssignmentPicker'
import ProctoringMetrics from './components/proctoring/ProctoringMetrics'
import StudentLiveTable from './components/proctoring/StudentLiveTable'
import FaceManualReviewPanel from './components/proctoring/FaceManualReviewPanel'
import ProctorChatDrawer, { type ProctorChatTarget } from './components/proctoring/ProctorChatDrawer'
import ViolationLogTable from './components/proctoring/ViolationLogTable'
import {
  getProctorChatThreads,
  type ProctorChatMessage,
  type ProctorChatThreadSummary,
} from '../../api/proctor-chat.api'
import { getSocket } from '../../api/socket'
import { violationTypeLabels } from './constants/violationLog.constants'
import { useTeacherProctorAssignments } from './hooks/useTeacherProctorAssignments'
import { useLiveProctorSocket } from './hooks/useLiveProctorSocket'
import {
  extendTeacherAttemptTime,
  forceSubmitTeacherAttempt,
  getTeacherLiveProctoringSessions,
  getTeacherLiveProctoringViolations,
  reviewTeacherViolation,
} from './api/teacher-exams.api'
import type { ProctoringSessionRecord, ViolationRecord } from './types/teacher-exam.types'
import type { TeacherPaginationMeta } from './api/teacher-exams.api'
import type { ProctorAssignmentApiDto } from './types/teacher-course-api.types'

type ProctoringTab = 'live' | 'violations' | 'face' | 'chat'

const REFRESH_MS = 10_000
const ASSIGNMENT_PAGE_SIZE = 10
const VIOLATION_PAGE_SIZE = 10
const emptyViolationPagination: TeacherPaginationMeta = {
  page: 1,
  pageSize: VIOLATION_PAGE_SIZE,
  totalItems: 0,
  totalPages: 1,
}

function reviewStatusLabel(status: NonNullable<ViolationRecord['reviewStatus']>) {
  switch (status) {
    case 'PENDING': return 'Chưa xem'
    case 'REVIEWED': return 'Đã xem'
    case 'CONFIRMED': return 'Xác nhận vi phạm'
    case 'DISMISSED': return 'Bỏ qua vi phạm'
    case 'WARNED': return 'Đã cảnh cáo sinh viên'
    case 'FORCE_SUBMITTED': return 'Buộc nộp bài'
    case 'INVALIDATED': return 'Hủy bài'
    default: return status
  }
}

export default function TeacherLiveProctorPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const scheduleId = params.get('scheduleId') ?? ''
  const [assignmentPage, setAssignmentPage] = useState(1)
  const [assignmentSearch, setAssignmentSearch] = useState('')
  const [debouncedAssignmentSearch] = useDebounce(assignmentSearch.trim(), 300)
  const assignmentQuery = useMemo(() => ({
    page: assignmentPage,
    pageSize: ASSIGNMENT_PAGE_SIZE,
    keyword: debouncedAssignmentSearch || undefined,
    status: 'OPEN' as const,
  }), [assignmentPage, debouncedAssignmentSearch])
  const assignmentsData = useTeacherProctorAssignments(assignmentQuery)

  const [activeTab, setActiveTab] = useState<ProctoringTab>(() => params.get('tab') === 'violations' ? 'violations' : 'live')
  const [sessions, setSessions] = useState<ProctoringSessionRecord[]>([])
  const [violations, setViolations] = useState<ViolationRecord[]>([])
  const [scheduleTitle, setScheduleTitle] = useState('Ca thi')
  const [examId, setExamId] = useState('')
  const [scheduleEnded, setScheduleEnded] = useState(() => params.get('scheduleStatus') === 'CLOSED')
  const [extendedNotice, setExtendedNotice] = useState<{ count: number; effectiveEndTime: string } | null>(null)
  const [liveSearchQuery, setLiveSearchQuery] = useState('')
  const [violationSearchQuery, setViolationSearchQuery] = useState('')
  const [debouncedViolationSearch] = useDebounce(violationSearchQuery.trim(), 300)
  const [selectedViolationStudentId, setSelectedViolationStudentId] = useState('ALL')
  const [selectedViolationType, setSelectedViolationType] = useState<'ALL' | ViolationRecord['type']>('ALL')
  const [violationPage, setViolationPage] = useState(1)
  const [violationPagination, setViolationPagination] = useState<TeacherPaginationMeta>(emptyViolationPagination)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [loadedRequestKey, setLoadedRequestKey] = useState('')
  const [evidence, setEvidence] = useState<{ url: string; type: ViolationRecord['type'] } | null>(null)
  const [extensionTarget, setExtensionTarget] = useState<ProctoringSessionRecord | null>(null)
  const [isExtendingTime, setIsExtendingTime] = useState(false)
  const [chatThreads, setChatThreads] = useState<ProctorChatThreadSummary[]>([])
  const [chatTarget, setChatTarget] = useState<ProctorChatTarget | null>(null)
  const chatTargetRef = useRef<ProctorChatTarget | null>(null)
  const sessionsRef = useRef<ProctoringSessionRecord[]>([])
  useEffect(() => {
    chatTargetRef.current = chatTarget
  }, [chatTarget])
  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])
  const [proctoringAction, setProctoringAction] = useState<{
    action: 'WARN' | 'FORCE_SUBMIT'
    attemptId?: string
    violationId?: string
    studentName: string
    studentCode: string
  } | null>(null)
  const [isApplyingAction, setIsApplyingAction] = useState(false)

  const {
    liveAttemptId,
    liveStreamType,
    liveSessionId,
    liveStatus,
    remoteStream,
    videoRef,
    startLive,
    stopLive,
    captureManualLiveEvidence,
  } = useLiveProctorSocket({
    scheduleId,
    violationPage,
    debouncedViolationSearch,
    selectedViolationStudentId,
    selectedViolationType,
    setSessions,
    setViolations,
    setViolationPagination,
    setScheduleTitle,
    onSwitchToLiveTab: () => setActiveTab('live'),
  })

  const requestKey = [
    scheduleId,
    violationPage,
    debouncedViolationSearch,
    selectedViolationStudentId,
    selectedViolationType,
  ].join(':')
  const loading = Boolean(scheduleId) && loadedRequestKey !== requestKey

  useEffect(() => {
    if (!scheduleId) return

    let active = true
    void Promise.all([
      getTeacherLiveProctoringSessions(scheduleId),
      getTeacherLiveProctoringViolations(scheduleId, {
        page: violationPage,
        pageSize: VIOLATION_PAGE_SIZE,
        keyword: debouncedViolationSearch || undefined,
        studentId: selectedViolationStudentId === 'ALL' ? undefined : selectedViolationStudentId,
        violationType: selectedViolationType === 'ALL' ? undefined : selectedViolationType,
      }),
    ]).then(([sessionData, violationItems]) => {
      if (!active) return
      const nowMs = Date.now()
      const scheduleEndMs = new Date(sessionData.schedule.endTime).getTime()
      const effectiveEndIso = sessionData.schedule.effectiveEndTime ?? sessionData.schedule.endTime
      const effectiveEndMs = new Date(effectiveEndIso).getTime()
      const activeInProgressSessions = sessionData.items.filter(
        (item) => item.attemptStatus === 'IN_PROGRESS' && (!item.deadlineAt || new Date(item.deadlineAt).getTime() > nowMs),
      )
      const hasEnded = effectiveEndMs <= nowMs && activeInProgressSessions.length === 0
      const activeExtendedCount = sessionData.schedule.activeExtendedCount
        ?? activeInProgressSessions.filter((item) => item.deadlineAt && new Date(item.deadlineAt).getTime() > scheduleEndMs).length
      setExamId(sessionData.schedule.examId)
      setScheduleTitle(sessionData.schedule.title)
      setScheduleEnded(hasEnded)
      setExtendedNotice(
        !hasEnded && scheduleEndMs <= nowMs && activeExtendedCount > 0
          ? { count: activeExtendedCount, effectiveEndTime: effectiveEndIso }
          : null,
      )
      if (hasEnded) {
        setActiveTab((current) => (current === 'live' || current === 'face' ? 'violations' : current))
      }
      setSessions(sessionData.items)
      setViolations(violationItems.items)
      setViolationPagination(violationItems.pagination)
      setLoadedRequestKey(requestKey)
    }).catch(() => {
      if (!active) return
      setLoadedRequestKey(requestKey)
      toast.error('Không thể tải dữ liệu giám sát ca thi.')
    })

    return () => {
      active = false
    }
  }, [debouncedViolationSearch, refreshVersion, requestKey, scheduleId, selectedViolationStudentId, selectedViolationType, violationPage])

  const handleReviewViolation = useCallback(async (
    violationId: string,
    reviewStatus: NonNullable<ViolationRecord['reviewStatus']>,
  ) => {
    if (!examId || !scheduleId) return
    if (reviewStatus === 'WARNED') {
      const violation = violations.find((item) => item.id === violationId)
      if (violation) setProctoringAction({ action: 'WARN', violationId, studentName: violation.studentName, studentCode: violation.studentCode })
      return
    }
    if (reviewStatus === 'FORCE_SUBMITTED' || reviewStatus === 'INVALIDATED') return
    try {
      await reviewTeacherViolation(examId, scheduleId, violationId, {
        reviewStatus,
        reviewNote: reviewStatusLabel(reviewStatus),
      })
      setViolations((current) => current.map((violation) => violation.id === violationId
        ? { ...violation, reviewStatus, reviewNote: reviewStatusLabel(reviewStatus), reviewedAt: new Date().toISOString() }
        : violation))
      toast.success('Đã cập nhật xử lý vi phạm.')
    } catch {
      toast.error('Không thể cập nhật xử lý vi phạm.')
    }
  }, [examId, scheduleId, violations])

  const applyProctoringAction = useCallback(async (reason: string) => {
    if (!proctoringAction || !examId || !scheduleId) return
    setIsApplyingAction(true)
    try {
      if (proctoringAction.action === 'WARN' && proctoringAction.violationId) {
        await reviewTeacherViolation(examId, scheduleId, proctoringAction.violationId, { reviewStatus: 'WARNED', reviewNote: reason })
        setViolations((current) => current.map((item) => item.id === proctoringAction.violationId
          ? { ...item, reviewStatus: 'WARNED', reviewNote: reason, reviewedAt: new Date().toISOString() }
          : item))
        toast.success('Đã gửi cảnh cáo cho sinh viên.')
      } else if (proctoringAction.action === 'FORCE_SUBMIT' && proctoringAction.attemptId) {
        const result = await forceSubmitTeacherAttempt(examId, scheduleId, proctoringAction.attemptId, reason)
        if (result.gradingPending) toast.warning('Đã buộc nộp bài; phần chấm tự động cần được giảng viên kiểm tra lại.')
        else toast.success('Đã buộc nộp bài. Các câu trả lời đã lưu được giữ để chấm và xem xét.')
        setRefreshVersion((current) => current + 1)
      }
      setProctoringAction(null)
    } catch {
      toast.error('Không thể xử lý. Hãy kiểm tra trạng thái bài thi và thử lại.')
    } finally {
      setIsApplyingAction(false)
    }
  }, [examId, proctoringAction, scheduleId])

  useEffect(() => {
    if (!scheduleId) return
    const intervalId = window.setInterval(() => setRefreshVersion((current) => current + 1), REFRESH_MS)
    return () => window.clearInterval(intervalId)
  }, [scheduleId])

  const filteredSessions = useMemo(() => sessions.filter((session) => {
    const keyword = liveSearchQuery.trim().toLocaleLowerCase('vi')
    return !keyword ||
      session.studentName.toLocaleLowerCase('vi').includes(keyword) ||
      session.studentCode.toLocaleLowerCase('vi').includes(keyword)
  }).sort((a, b) => Number(b.attemptStatus === 'IN_PROGRESS') - Number(a.attemptStatus === 'IN_PROGRESS')
    || b.violationCount - a.violationCount || a.studentCode.localeCompare(b.studentCode)), [liveSearchQuery, sessions])

  const violationStudentOptions = useMemo(() => [
    { value: 'ALL', label: 'Tất cả sinh viên' },
    ...sessions
      .map((session) => ({
        value: session.studentId,
        label: `${session.studentCode} - ${session.studentName}`,
      }))
      .sort((first, second) => first.label.localeCompare(second.label, 'vi')),
  ], [sessions])

  const violationTypeOptions = useMemo(() => [
    { value: 'ALL', label: 'Tất cả loại vi phạm' },
    ...Object.entries(violationTypeLabels)
      .map(([value, label]) => ({ value, label: label ?? value }))
      .sort((first, second) => first.label.localeCompare(second.label, 'vi')),
  ], [])

  const openProctoringAssignment = useCallback((assignment: ProctorAssignmentApiDto) => {
    const tab = assignment.status === 'CLOSED' ? 'violations' : 'live'
    setActiveTab(tab)
    setScheduleEnded(assignment.status === 'CLOSED')
    setViolationSearchQuery('')
    setSelectedViolationStudentId('ALL')
    setSelectedViolationType('ALL')
    setViolationPage(1)
    navigate(`/teacher/proctoring?scheduleId=${encodeURIComponent(assignment.scheduleId)}&courseOfferingId=${encodeURIComponent(assignment.courseOffering.id)}&tab=${tab}&scheduleStatus=${assignment.status}&from=proctoring`)
  }, [navigate])

  const extendAttemptTime = useCallback(async (extraMinutes: number, reason: string) => {
    if (!extensionTarget) return
    setIsExtendingTime(true)
    try {
      const result = await extendTeacherAttemptTime(extensionTarget.attemptId, extraMinutes, reason)
      toast.success(`Đã gia hạn ${result.extraMinutes} phút cho ${result.studentName}. Hạn mới: ${formatDateTime(result.newDeadline)}.`)
      setExtensionTarget(null)
      setRefreshVersion((current) => current + 1)
    } catch {
      toast.error('Không thể gia hạn thời gian làm bài.')
    } finally {
      setIsExtendingTime(false)
    }
  }, [extensionTarget])

  useEffect(() => {
    if (!scheduleId) return
    let active = true
    void getProctorChatThreads(scheduleId)
      .then((items) => {
        if (active) setChatThreads(items)
      })
      .catch(() => undefined)

    const socket = getSocket()
    const handleChatMessage = (incoming: ProctorChatMessage) => {
      if (incoming.scheduleId !== scheduleId) return
      const isViewingThisStudent = chatTargetRef.current?.studentId === incoming.studentId
      setChatThreads((current) => {
        const idx = current.findIndex((item) => item.studentId === incoming.studentId)
        const lastMessage = {
          id: incoming.id,
          content: incoming.content,
          hasAttachment: Boolean(incoming.attachmentUrl),
          senderRole: incoming.senderRole,
          senderName: incoming.senderName,
          createdAt: incoming.createdAt,
        }
        const unreadDelta = incoming.senderRole === 'STUDENT' && !isViewingThisStudent ? 1 : 0
        if (idx === -1) {
          return [{
            studentId: incoming.studentId,
            studentCode: incoming.studentCode,
            studentName: incoming.studentName,
            unreadCount: unreadDelta,
            totalCount: 1,
            lastMessage,
          }, ...current]
        }
        const updated: ProctorChatThreadSummary = {
          ...current[idx],
          unreadCount: incoming.senderRole === 'PROCTOR' ? 0 : current[idx].unreadCount + unreadDelta,
          totalCount: current[idx].totalCount + 1,
          lastMessage,
        }
        return [updated, ...current.filter((_, i) => i !== idx)]
      })

      if (incoming.senderRole === 'STUDENT' && !isViewingThisStudent) {
        const toastId = `proctor-chat-${incoming.id}`
        toast.info(
          <button
            type="button"
            onClick={() => {
              toast.dismiss(toastId)
              const matched = sessionsRef.current.find((s) => s.studentId === incoming.studentId)
              setChatTarget({
                studentId: incoming.studentId,
                studentCode: incoming.studentCode,
                studentName: incoming.studentName,
                attemptId: incoming.attemptId ?? matched?.attemptId ?? null,
                canExtendTime: matched?.attemptStatus === 'IN_PROGRESS',
              })
            }}
            className="w-full text-left cursor-pointer"
          >
            <p className="text-xs font-semibold text-slate-900">
              Tin nhắn mới từ {incoming.studentName} ({incoming.studentCode})
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{incoming.content}</p>
            <p className="mt-1 text-[11px] font-medium text-blue-600">Nhấn để mở khung chat</p>
          </button>,
          {
            id: toastId,
            duration: 8000,
          },
        )
      }
    }

    socket.on('proctor:chat:message', handleChatMessage)
    return () => {
      active = false
      socket.off('proctor:chat:message', handleChatMessage)
    }
  }, [scheduleId, refreshVersion])

  const unreadChatByStudent = useMemo(
    () => chatThreads.reduce<Record<string, number>>((acc, item) => {
      if (item.unreadCount > 0) acc[item.studentId] = item.unreadCount
      return acc
    }, {}),
    [chatThreads],
  )
  const totalUnreadChatCount = useMemo(
    () => chatThreads.reduce((sum, item) => sum + item.unreadCount, 0),
    [chatThreads],
  )

  const handleMarkChatRead = useCallback((studentId: string) => {
    setChatThreads((current) =>
      current.map((item) => (item.studentId === studentId ? { ...item, unreadCount: 0 } : item)),
    )
  }, [])

  const liveStudent = sessions.find((session) => session.attemptId === liveAttemptId) ?? null
  const activeSessions = sessions.filter((session) => session.attemptStatus === 'IN_PROGRESS' && session.isOnline)
  const onlineCount = activeSessions.length
  const cameraActiveCount = activeSessions.filter((session) => session.webcamStatus === 'ACTIVE').length
  const screenActiveCount = activeSessions.filter((session) => session.screenShareStatus === 'ACTIVE').length
  const totalViolationCount = sessions.reduce((total, session) => total + session.violationCount, 0)

  return (
    <TeacherLayout mainClassName="space-y-5">
          {scheduleId && (
            <ExamDetailBackButton
              onBack={() => navigate(params.get('from') === 'invigilation' ? '/teacher/invigilation-schedule' : '/teacher/proctoring')}
              label={params.get('from') === 'invigilation' ? 'Quay lại lịch coi thi' : 'Quay lại giám sát ca thi'}
            />
          )}
          <TeacherPageHeader
            title="Giám sát ca thi"
            description={scheduleId ? scheduleTitle : 'Chọn một ca thi từ lịch coi thi để mở phòng giám sát.'}
            icon={<ShieldAlert size={21} />}
            actions={
              <button
                type="button"
                onClick={() => {
                  if (scheduleId) setRefreshVersion((current) => current + 1)
                  else void assignmentsData.retry()
                }}
                disabled={scheduleId ? loading : assignmentsData.loading}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer shadow-2xs"
              >
                <RefreshCw size={15} /> Làm mới
              </button>
            }
          />

          {!scheduleId ? (
            <ProctoringAssignmentPicker
              assignments={assignmentsData.assignments}
              pagination={assignmentsData.pagination}
              searchQuery={assignmentSearch}
              loading={assignmentsData.loading}
              error={assignmentsData.error}
              onSearchChange={(query) => { setAssignmentSearch(query); setAssignmentPage(1) }}
              onPageChange={setAssignmentPage}
              onReset={() => { setAssignmentSearch(''); setAssignmentPage(1) }}
              onRetry={assignmentsData.retry}
              onOpen={openProctoringAssignment}
            />
          ) : (
            <>
              <ProctoringMetrics
                onlineCount={onlineCount}
                cameraActiveCount={cameraActiveCount}
                screenActiveCount={screenActiveCount}
                totalViolationCount={totalViolationCount}
              />

              {extendedNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                  <span>
                    Ca thi đã quá giờ đóng chuẩn — đang tiếp tục giám sát trực tiếp <strong>{extendedNotice.count}</strong> thí sinh được gia hạn thời gian đến <strong>{formatDateTime(extendedNotice.effectiveEndTime)}</strong>.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-b border-gray-200">
                {!scheduleEnded && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                      activeTab === 'live' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Video size={16} /> Live proctoring
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('violations')}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === 'violations' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <AlertTriangle size={16} /> Nhật ký vi phạm ({totalViolationCount})
                </button>
                {!scheduleEnded && <button type="button" onClick={() => setActiveTab('face')}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${activeTab === 'face' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>
                  <ShieldAlert size={16} /> Xác minh danh tính
                </button>}
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors cursor-pointer ${
                    activeTab === 'chat' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <MessageCircle size={16} /> Hỗ trợ thí sinh
                  {totalUnreadChatCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                      {totalUnreadChatCount > 9 ? '9+' : totalUnreadChatCount}
                    </span>
                  )}
                </button>
              </div>

              {activeTab === 'face' && !scheduleEnded ? <FaceManualReviewPanel scheduleId={scheduleId} refreshVersion={refreshVersion} /> : activeTab === 'chat' ? (
                <TeacherTablePanel>
                  <div className="border-b border-gray-100 px-5 py-3.5 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-950">Tin nhắn hỗ trợ từ thí sinh</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Bao gồm tin nhắn trong lúc đang thi và cả thí sinh báo lỗi từ bên ngoài phòng thi.
                      </p>
                    </div>
                  </div>
                  {chatThreads.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                        <MessageCircle size={22} />
                      </span>
                      <p className="text-sm font-semibold text-slate-800">Chưa có yêu cầu hỗ trợ nào</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Khi sinh viên nhắn báo lỗi hoặc gửi ảnh sự cố, tin nhắn sẽ xuất hiện ngay tại đây.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {chatThreads.map((thread) => {
                        const matchedSession = sessions.find((s) => s.studentId === thread.studentId)
                        const initials = thread.studentName
                          .trim()
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join('')
                          .toUpperCase() || 'SV'
                        return (
                          <li key={thread.studentId}>
                            <button
                              type="button"
                              onClick={() => setChatTarget({
                                studentId: thread.studentId,
                                studentCode: thread.studentCode,
                                studentName: thread.studentName,
                                attemptId: matchedSession?.attemptId ?? null,
                                canExtendTime: matchedSession?.attemptStatus === 'IN_PROGRESS',
                              })}
                              className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors cursor-pointer ${
                                thread.unreadCount > 0 ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                                <div
                                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                    thread.unreadCount > 0
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {initials}
                                  {thread.unreadCount > 0 && (
                                    <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold text-slate-900">{thread.studentName}</span>
                                    <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">
                                      {thread.studentCode}
                                    </span>
                                    {thread.unreadCount > 0 && (
                                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                        {thread.unreadCount} tin mới
                                      </span>
                                    )}
                                  </div>
                                  {thread.lastMessage && (
                                    <p className="mt-1 truncate text-xs text-slate-500">
                                      <span className="font-semibold text-slate-700">
                                        {thread.lastMessage.senderRole === 'PROCTOR' ? `GV ${thread.lastMessage.senderName}: ` : 'SV: '}
                                      </span>
                                      {thread.lastMessage.hasAttachment ? '[Ảnh đính kèm] ' : ''}
                                      {thread.lastMessage.content}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1.5">
                                {thread.lastMessage && (
                                  <span className="text-[11px] text-slate-400">
                                    {formatDateTime(thread.lastMessage.createdAt)}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700">
                                  <MessageCircle size={13} /> Mở chat
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </TeacherTablePanel>
              ) : activeTab === 'live' ? (
                <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_300px]">
                  <TeacherTablePanel>
                    <TeacherToolbar
                      filters={<h3 className="text-sm font-semibold text-slate-950">Sinh viên đang làm bài</h3>}
                      searchValue={liveSearchQuery}
                      onSearchChange={setLiveSearchQuery}
                      searchPlaceholder="Tìm MSSV hoặc họ tên..."
                      onReset={() => setLiveSearchQuery('')}
                    />
                    <StudentLiveTable
                      sessions={filteredSessions}
                      liveAttemptId={liveAttemptId}
                      liveStreamType={liveStreamType}
                      unreadChatByStudent={unreadChatByStudent}
                      onStartLive={startLive}
                      onStopLive={stopLive}
                      onOpenChat={(session) => setChatTarget({
                        studentId: session.studentId,
                        studentCode: session.studentCode,
                        studentName: session.studentName,
                        attemptId: session.attemptId,
                        canExtendTime: session.attemptStatus === 'IN_PROGRESS',
                      })}
                      onExtendTime={setExtensionTarget}
                      onForceSubmit={(session) => setProctoringAction({ action: 'FORCE_SUBMIT', attemptId: session.attemptId, studentName: session.studentName, studentCode: session.studentCode })}
                    />
                  </TeacherTablePanel>

                  <LiveStreamPanel
                    liveStudent={liveStudent}
                    liveStatus={liveStatus}
                    liveSessionId={liveSessionId}
                    liveStreamType={liveStreamType}
                    remoteStream={remoteStream}
                    videoRef={videoRef}
                    onCapture={captureManualLiveEvidence}
                  />
                </div>
              ) : (
                <TeacherTablePanel>
                  <TeacherToolbar
                    filters={
                      <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center">
                        <h3 className="text-sm font-semibold text-slate-950">Nhật ký bằng chứng vi phạm</h3>
                        <AppSelect
                          value={selectedViolationStudentId}
                          options={violationStudentOptions}
                          onChange={(value) => {
                            setSelectedViolationStudentId(value)
                            setViolationPage(1)
                          }}
                          disabled={violationStudentOptions.length <= 1}
                          placeholder="Lọc theo sinh viên"
                          className="w-full sm:w-72"
                          buttonClassName="rounded-lg"
                        />
                        <AppSelect
                          value={selectedViolationType}
                          options={violationTypeOptions}
                          onChange={(value) => {
                            setSelectedViolationType(value as 'ALL' | ViolationRecord['type'])
                            setViolationPage(1)
                          }}
                          placeholder="Lọc theo loại vi phạm"
                          className="w-full sm:w-64"
                          buttonClassName="rounded-lg"
                        />
                      </div>
                    }
                    searchValue={violationSearchQuery}
                    onSearchChange={(value) => {
                      setViolationSearchQuery(value)
                      setViolationPage(1)
                    }}
                    searchPlaceholder="Tìm MSSV hoặc họ tên..."
                    onReset={() => {
                      setViolationSearchQuery('')
                      setSelectedViolationStudentId('ALL')
                      setSelectedViolationType('ALL')
                      setViolationPage(1)
                    }}
                  />
                  <ViolationLogTable
                    violations={violations}
                    onViewEvidence={(url, type) => setEvidence({ url, type })}
                    loading={loading}
                    pagination={violationPagination}
                    onPageChange={setViolationPage}
                    onRefresh={() => setRefreshVersion((current) => current + 1)}
                    onReviewViolation={handleReviewViolation}
                  />
                </TeacherTablePanel>
              )}
            </>
          )}

      {extensionTarget && (
        <ExtendTimeModal
          session={extensionTarget}
          submitting={isExtendingTime}
          onClose={() => setExtensionTarget(null)}
          onSubmit={extendAttemptTime}
        />
      )}

      {proctoringAction && <ProctoringActionModal key={`${proctoringAction.action}:${proctoringAction.attemptId ?? proctoringAction.violationId}`}
        action={proctoringAction.action} studentName={proctoringAction.studentName} studentCode={proctoringAction.studentCode}
        submitting={isApplyingAction} onClose={() => setProctoringAction(null)} onConfirm={applyProctoringAction} />}

      <EvidenceImageModal
        imageUrl={evidence?.url ?? null}
        onClose={() => setEvidence(null)}
        title="Ảnh bằng chứng vi phạm"
        description={evidence && ['CAMERA_BLOCKED', 'CAMERA_DISCONNECTED', 'CAMERA_PERMISSION_DENIED'].includes(evidence.type)
          ? 'Ảnh cũ có thể là khung hình cuối trước khi camera ngừng gửi hình; ảnh không chứng minh camera hoạt động tại thời điểm báo lỗi.'
          : undefined}
      />

      {scheduleId && chatTarget && (
        <ProctorChatDrawer
          key={`${scheduleId}:${chatTarget.studentId}`}
          scheduleId={scheduleId}
          target={chatTarget}
          readOnly={scheduleEnded}
          onClose={() => setChatTarget(null)}
          onMessagesRead={handleMarkChatRead}
          onExtendTime={() => {
            const matched = sessions.find((s) => s.studentId === chatTarget.studentId)
            if (matched) setExtensionTarget(matched)
          }}
        />
      )}
    </TeacherLayout>
  )
}
